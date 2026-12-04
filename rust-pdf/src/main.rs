use axum::{
    body::Body,
    extract::{Query, State},
    http::{header, HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use cap_std::{ambient_authority, fs::Dir};
use std::{collections::HashMap, env, fs, io, os::unix::fs::{FileTypeExt, PermissionsExt}, sync::Arc};
use tokio::{io::{AsyncReadExt, AsyncSeekExt}, net::UnixListener};
use tokio_util::io::ReaderStream;

fn parse_range(value: &str, size: u64) -> Result<Option<(u64, u64)>, ()> {
    let Some((start, end)) = value.strip_prefix("bytes=").and_then(|v| v.split_once('-')) else {
        return Ok(None);
    };
    if (start.is_empty() && end.is_empty()) || !start.bytes().chain(end.bytes()).all(|b| b.is_ascii_digit()) {
        return Ok(None);
    }
    let last = size.checked_sub(1).ok_or(())?;
    if start.is_empty() {
        let count = end.parse::<u64>().map_err(|_| ())?;
        return if count == 0 { Err(()) } else { Ok(Some((size.saturating_sub(count), last))) };
    }
    let start = start.parse::<u64>().map_err(|_| ())?;
    let end = if end.is_empty() { last } else { end.parse::<u64>().map_err(|_| ())?.min(last) };
    if start > end { Err(()) } else { Ok(Some((start, end))) }
}

fn allowed_path(path: &str) -> bool {
    path.len() <= 960 && path.to_ascii_lowercase().ends_with(".pdf")
        && !path.contains('\\')
        && path.split('/').all(|segment| {
            !segment.is_empty() && !segment.starts_with('.') && !segment.chars().any(char::is_control)
        })
}

async fn read_pdf(
    State(root): State<Arc<Dir>>,
    Query(query): Query<HashMap<String, String>>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    let Some(path) = query.get("path").filter(|p| allowed_path(p)).cloned() else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    let opened = tokio::task::spawn_blocking(move || {
        // Check before opening, then serve only the descriptor that was opened.
        if !root.metadata(&path)?.is_file() {
            return Err(io::ErrorKind::NotFound.into());
        }
        let file = root.open(&path)?.into_std();
        let metadata = file.metadata()?;
        if metadata.is_file() { Ok((file, metadata.len())) }
        else { Err(io::Error::from(io::ErrorKind::NotFound)) }
    }).await;
    let Ok(Ok((file, size))) = opened else { return StatusCode::NOT_FOUND.into_response() };
    let range = headers.get(header::RANGE).and_then(|v| v.to_str().ok())
        .map_or(Ok(None), |v| parse_range(v, size));
    let mut result = Response::builder()
        .header(header::CONTENT_TYPE, "application/pdf")
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "no-cache")
        .header("x-content-type-options", "nosniff");
    let (offset, length) = match range {
        Err(()) => return result.status(416).header(header::CONTENT_RANGE, format!("bytes */{size}"))
            .body(Body::empty()).unwrap(),
        Ok(Some((first, last))) => {
            result = result.status(206).header(header::CONTENT_RANGE, format!("bytes {first}-{last}/{size}"));
            (first, last - first + 1)
        }
        Ok(None) => (0, size),
    };
    result = result.header(header::CONTENT_LENGTH, length);
    if method == Method::HEAD { return result.body(Body::empty()).unwrap(); }
    let mut file = tokio::fs::File::from_std(file);
    if file.seek(io::SeekFrom::Start(offset)).await.is_err() { return StatusCode::INTERNAL_SERVER_ERROR.into_response(); }
    result.body(Body::from_stream(ReaderStream::new(file.take(length)))).unwrap()
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() -> io::Result<()> {
    let root = Dir::open_ambient_dir(env::var("LIB_DIR").unwrap_or_else(|_| "/library".to_owned()), ambient_authority())?;
    let path = env::var("PDF_SOCKET").unwrap_or_else(|_| "/run/drive-pdf/reader.sock".to_owned());
    if let Ok(metadata) = fs::symlink_metadata(&path) {
        if !metadata.file_type().is_socket() || std::os::unix::net::UnixStream::connect(&path).is_ok() {
            return Err(io::ErrorKind::AlreadyExists.into());
        }
        fs::remove_file(&path)?;
    }
    let listener = UnixListener::bind(&path)?;
    fs::set_permissions(&path, fs::Permissions::from_mode(0o660))?;
    axum::serve(listener, Router::new().route("/read", get(read_pdf)).with_state(Arc::new(root))).await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ranges_and_paths() {
        assert_eq!(parse_range("bytes=1-3", 5), Ok(Some((1, 3))));
        assert_eq!(parse_range("bytes=-2", 5), Ok(Some((3, 4))));
        assert_eq!(parse_range("bytes=5-", 5), Err(()));
        assert_eq!(parse_range("bytes=0-0", 0), Err(()));
        assert!(allowed_path("Apuntes/tema.pdf"));
        assert!(!allowed_path("../fuera.pdf"));
    }
}
