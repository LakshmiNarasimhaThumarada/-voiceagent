from fastapi import FastAPI, Request


def install_security_headers(app: FastAPI) -> None:
    """Applies baseline OWASP HTTP security headers across all responses."""

    @app.middleware("http")
    async def security_headers_middleware(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        # Allow microphone strictly on our own origin for WebRTC voice control.
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), geolocation=(), microphone=(self)",
        )
        return response
