# Only the backend runs on Northflank

The private `nutri-buddy` GitHub repository contains all source code. `backend/` becomes one Northflank Sandbox service. `mobile/` becomes the app installed on your phone; it is not a second hosted service.

Follow [the full setup guide](../docs/NORTHFLANK_SETUP.md).

| Northflank setting         | Value                  |
| -------------------------- | ---------------------- |
| Service name               | `nutri-buddy-api`      |
| Repository / branch        | `nutri-buddy` / `main` |
| Dockerfile                 | `/backend/Dockerfile`  |
| Build context              | `/backend`             |
| Public HTTP container port | `3001`                 |
| HTTP health path           | `/health`              |
| Instances                  | `1`                    |

Set these as backend **runtime** variables:

| Variable                   | Value                                                           |
| -------------------------- | --------------------------------------------------------------- |
| `ANALYSIS_ACCESS_MODE`     | `sandbox`                                                       |
| `ANALYSIS_ACCESS_TOKEN`    | Generated token in ignored `.deployment/northflank-testing.env` |
| `GEMINI_API_KEY`           | Existing key from ignored `backend/.env`                        |
| `GEMINI_MODEL`             | `gemini-3.5-flash-lite`                                         |
| `ANALYSIS_HOURLY_LIMIT`    | `10`                                                            |
| `HOST`                     | `0.0.0.0`                                                       |
| `PORT`                     | `3001`                                                          |
| `ANALYSIS_ALLOWED_ORIGINS` | Blank for native phone apps                                     |

`/health` is public and makes no Gemini call. Expect `configured: true` and `accessMode: "sandbox"`. `/foods` and `/analyze` require a bearer token supplied by the private mobile app. The Gemini key remains on the backend. Request counters are process-local, reset on restart and are not financial caps.

Generate/reuse the local testing token with `npm --prefix backend run prepare:northflank`, then push the original repository root. Keep actual `.env` files and `.deployment/` out of Git. After deployment, configure the app with the backend HTTPS URL and create an installable preview build as described in the guide.
