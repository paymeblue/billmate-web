## Blue U-Mate Web

Blue U-Mate Web is a Next.js frontend for the Blue electricity purchase experience. It is wired around the current `blue-personal-backend` power endpoints and focuses on:

- persistent customer sessions via localStorage
- state and disco selection before meter verification
- realtime estimated kWh preview while the user enters the vend amount
- direct Android and iOS download handoff links

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Point `NEXT_PUBLIC_API_BASE_URL` to the backend API, for example `http://localhost:3000/api`.
3. Install dependencies and start the app:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Backend integration

This frontend expects a valid Blue customer token in localStorage under `customerToken`. You can either:

- paste the token into the session form on the page, or
- open the app with `?token=<accessToken>&refreshToken=<refreshToken>`

The electricity flow currently uses:

- `GET /power/providers?state=<state>`
- `POST /power/verify-meter`
- `POST /power/vend`

## Verification

```bash
npm run lint
npm run build
```

Both commands pass in the current repository state.

## Notes

The backend already validates the meter and completes vending, but it does not currently expose a dedicated electricity tariff endpoint. Because of that, the kWh figure in the UI is presented as a realtime estimate based on the verified disco and customer context until a backend tariff endpoint is added.
