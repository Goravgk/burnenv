
class SecretSecurityHeadersMiddleware:
    """
    Adds security headers to all Snipvault secret API responses.
    Prevents browser and proxy caching and referrer leakage.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        if request.path.startswith("/api/secrets/"):

            response["Cache-Control"] = (
                "no-store, no-cache, must-revalidate"
            )

            response["Pragma"] = "no-cache"

            response["Expires"] = "0"

            response["Referrer-Policy"] = "no-referrer"

        return response
