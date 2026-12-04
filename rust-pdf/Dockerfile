FROM rust:1.88-bookworm AS build
WORKDIR /src
COPY Cargo.toml ./
COPY src ./src
RUN cargo test && cargo build --release
FROM debian:bookworm-slim
RUN mkdir -p /run/drive-pdf && chown 1000:1000 /run/drive-pdf
COPY --from=build /src/target/release/drive-pdf-reader /usr/local/bin/
USER 1000:1000
ENTRYPOINT ["/usr/local/bin/drive-pdf-reader"]
