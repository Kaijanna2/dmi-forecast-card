# DMI Forecast Card

A Home Assistant integration and Lovelace card for viewing weather forecasts from the Danish Meteorological Institute (DMI). The card can compare DMI forecasts with forecasts from YR/MET Norway.

## Features

- Search for a city and select one that has a DMI forecast.
- View temperature, precipitation, wind speed, and gusts in charts, alongside weather symbols and wind direction.
- See the hourly forecast for the next 48 hours and, optionally, the longer-range forecast for up to 10 days.
- View sunrise, sunset, day length, and forecast minimum and maximum temperatures.
- Use the DMI and YR toggles to show or hide each forecast source.
- Display the card interface in Danish or English, following Home Assistant's language setting.

## Installation

### HACS

1. In HACS, add `https://github.com/Kaijanna2/dmi-forecast-card` as a custom repository, selecting **Integration**.
2. Download **DMI Forecast Card** and restart Home Assistant.
3. Go to **Settings → Devices & services → Add integration** and add **DMI Forecast Card**.
4. Add a **DMI Forecast** card to a dashboard and choose a city in the card editor.

### Manual

1. Extract `dmi_forecast.zip` from a GitHub release into your Home Assistant configuration directory as `custom_components/dmi_forecast`.
2. Restart Home Assistant.
3. Go to **Settings → Devices & services → Add integration** and add **DMI Forecast Card**.
4. Add a **DMI Forecast** card to a dashboard and choose a city in the card editor.

The integration registers the card's JavaScript resource automatically. No separate Lovelace resource configuration is needed.

## Creating a release

Set the stable version in `manifest.json`, commit and push the changes, and push a matching tag, for example:

```sh
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions builds `dmi_forecast.zip` and attaches it to the GitHub release for HACS, creating the release if needed. The tag must match the manifest version and use the form `vMAJOR.MINOR.PATCH`. To build the same archive locally, run `sh scripts/build-release.sh`; the output is `dist/dmi_forecast.zip`. Its contents are intended to be extracted into `custom_components/dmi_forecast`.

## Data sources

- **Forecasts:** DMI and YR/MET Norway.
- **City search:** Open-Meteo Geocoding API. Search results are limited to cities for which DMI provides a forecast.

The integration needs an internet connection to retrieve forecasts and search for cities. YR data is optional; the card continues to show DMI data if the YR forecast is unavailable.
