# Weather Notification Agent

This project returns a 16-day Open-Meteo forecast classified for drying
conditions during the hours that matter to the app.

## Working hours and classification

All hours use the `Europe/Lisbon` timezone. The end of each work window is
exclusive:

- November through April: 09:00-17:00
- May through October: 09:00-20:00

For each day, the classifier averages relative humidity only over hourly
readings in that window. Sunshine duration is estimated within the same window
from hourly direct normal irradiance readings at or above 120 W/m², clipped to
the hours between local sunrise and sunset. Sunshine percentage is the estimated
sunshine duration divided by the daylight available during that work window.

A day is classified as `Good` when the work-window average humidity is at most
70% and sunshine covers at least 60% of the available daylight in the window.
If any hourly precipitation probability during the work window is at least 80%,
the day is automatically classified as `Poor`. Otherwise, a day is classified
as `Poor` when it does not meet the humidity and sunshine criteria.

## API

The Vercel `GET /api/notify` endpoint returns a JSON array with one record per
forecast date (16 days). Each record includes `date`, `classification`,
`humidityPercent`, `sunshineDurationHours`, `sunshinePercentOfDaylight`, and
`maxPrecipitationProbabilityPercent`. The precipitation value is the maximum
hourly probability during working hours, which is the value used for the
80%-or-higher `Poor` classification override. Other HTTP methods return
`405 Method Not Allowed`.

Configure `OPEN_METEO_LATITUDE` and `OPEN_METEO_LONGITUDE` in the environment.
For local development, `scripts/fetch_data.sh` reads these values from
`.env.local`.

## Scheduled Android notifications

Vercel runs `/api/cron-weather` every Sunday and Wednesday at 09:00 UTC on the
production deployment. The endpoint checks the 16-day forecast and sends one
Firebase Cloud Messaging notification to the configured topic when one or more
days are classified as `Poor`; the notification lists those dates. Vercel Cron
schedules use UTC, so 09:00 UTC is 09:00 or 10:00 in Lisbon depending on
daylight saving time.

Configure these Vercel environment variables for the production deployment:

- `CRON_SECRET`: a random secret used by Vercel Cron to authorize the endpoint
- `FIREBASE_SERVICE_ACCOUNT_JSON`: the Firebase service-account JSON contents
- `FCM_TOPIC`: the FCM topic the Android app subscribes to
- `OPEN_METEO_LATITUDE` and `OPEN_METEO_LONGITUDE`: forecast coordinates

The Android app must subscribe to the same topic specified by `FCM_TOPIC`. Keep
the service-account credentials and cron secret private; do not include them in
the Android app or source control. Configure the `CRON_SECRET` in Vercel so its
Cron requests include the matching `Authorization: Bearer <CRON_SECRET>` header.

## Local commands

```sh
npm run dev
bash scripts/fetch_data.sh > output.json
npm run classify [path-to-weather-json]
npm test
```

`npm run classify` reads `output.json` by default. The input must include the
hourly relative humidity, direct normal irradiance, and precipitation
probability, plus daily sunrise and sunset data requested by
`scripts/fetch_data.sh`.

## GitHub Actions deployment

Pushing to `master` runs `npm test`, deploys a Vercel Preview, and then deploys
to production only if the preview deployment succeeds.
Add these repository secrets in GitHub under **Settings > Secrets and variables
> Actions**:

- `VERCEL_TOKEN`: a Vercel access token
- `VERCEL_ORG_ID`: the Vercel team or account ID
- `VERCEL_PROJECT_ID`: the Vercel project ID
