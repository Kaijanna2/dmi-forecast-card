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

1. Copy this repository into your Home Assistant configuration directory as `custom_components/dmi_forecast`.
2. Restart Home Assistant.
3. Go to **Settings → Devices & services → Add integration** and add **DMI Forecast Card**.
4. Add a **DMI Forecast** card to a dashboard and choose a city in the card editor.

The integration registers the card's JavaScript resource automatically. No separate Lovelace resource configuration is needed.

## Data sources

- **Forecasts:** DMI and YR/MET Norway.
- **City search:** Open-Meteo Geocoding API. Search results are limited to cities for which DMI provides a forecast.

The integration needs an internet connection to retrieve forecasts and search for cities. YR data is optional; the card continues to show DMI data if the YR forecast is unavailable.
