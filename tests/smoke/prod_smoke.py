"""Read-only production/staging launch smoke test script.

Usage:
    python tests/smoke/prod_smoke.py https://your-domain.example
"""

import sys

import httpx


def main() -> int:
    base_url = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
    api_url = (sys.argv[2] if len(sys.argv) > 2 else f"{base_url}/api/v1").rstrip("/")
    if len(sys.argv) == 2 and "localhost:3000" in base_url:
        api_url = "http://localhost:8000/api/v1"

    print(f"Smoke testing site={base_url} api={api_url}")
    with httpx.Client(timeout=45.0, follow_redirects=True) as client:
        checks = [
            ("GET", f"{api_url}/healthz", 200),
            ("GET", f"{api_url}/readyz", 200),
            ("GET", f"{api_url}/jobs", 200),
            ("GET", f"{api_url}/categories", 200),
            ("GET", f"{api_url}/admin/jobs", 401),  # Must reject unauthenticated callers.
            ("GET", f"{base_url}/", 200),
            ("GET", f"{base_url}/robots.txt", 200),
            ("GET", f"{base_url}/sitemap.xml", 200),
        ]
        for method, url, expected in checks:
            resp = client.request(method, url)
            assert resp.status_code == expected, f"{method} {url}: got {resp.status_code}, expected {expected}"
            print(f"  PASS {method} {url} -> {resp.status_code}")

        # Verify security header baseline on API response.
        hdrs = client.get(f"{api_url}/healthz").headers
        assert hdrs.get("x-content-type-options") == "nosniff"
        assert hdrs.get("x-frame-options") == "DENY"
        assert hdrs.get("x-request-id")
        print("  PASS security + X-Request-ID headers")

    print("All launch smoke tests passed!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
