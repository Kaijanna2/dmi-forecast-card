"""DMI Forecast Card: serves the card and proxies DMI/geocoding requests."""

from __future__ import annotations

import asyncio
import logging
import time
from pathlib import Path

import aiohttp
import voluptuous as vol

from homeassistant.components import frontend, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import (
    CARD_URL,
    DMI_URL,
    DOMAIN,
    GEOCODE_URL,
    YR_CACHE_SECONDS,
    YR_URL,
    YR_USER_AGENT,
)

_LOGGER = logging.getLogger(__name__)
TIMEOUT = aiohttp.ClientTimeout(total=15)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if not hass.data.get(DOMAIN):
        hass.data[DOMAIN] = {}
        card = Path(__file__).parent / "frontend" / "dmi-forecast-card.js"
        await hass.http.async_register_static_paths(
            [StaticPathConfig(CARD_URL, str(card), False)]
        )
        websocket_api.async_register_command(hass, ws_search)
        websocket_api.async_register_command(hass, ws_forecast)
        websocket_api.async_register_command(hass, ws_yr)
    frontend.add_extra_js_url(hass, CARD_URL)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    frontend.remove_extra_js_url(hass, CARD_URL)
    return True


async def _dmi(session, **params) -> dict | None:
    async with session.get(
        DMI_URL, params={"cmd": "llj", **params}, timeout=TIMEOUT
    ) as resp:
        resp.raise_for_status()
        data = await resp.json(content_type=None)
    return data if isinstance(data, dict) and data.get("city") else None


async def _known_to_dmi(session, city: dict) -> dict | None:
    """Return the city only if DMI has a forecast for its GeoNames id."""
    try:
        data = await _dmi(session, id=city["id"], hrs=1, prm="temp")
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
        return None
    if not data:
        return None
    return {
        "id": str(city["id"]),
        "name": city["name"],
        "region": city.get("admin1") or "",
        "country": city.get("country") or data.get("country") or "",
    }


@websocket_api.websocket_command(
    {
        vol.Required("type"): "dmi_forecast/search",
        vol.Required("query"): str,
        vol.Optional("language", default="en"): str,
    }
)
@websocket_api.async_response
async def ws_search(hass: HomeAssistant, connection, msg) -> None:
    query = msg["query"].strip()
    if len(query) < 2:
        connection.send_result(msg["id"], [])
        return
    session = async_get_clientsession(hass)
    try:
        async with session.get(
            GEOCODE_URL,
            params={"name": query, "count": 10, "language": msg["language"]},
            timeout=TIMEOUT,
        ) as resp:
            resp.raise_for_status()
            found = (await resp.json()).get("results") or []
    except (aiohttp.ClientError, asyncio.TimeoutError) as err:
        connection.send_error(msg["id"], "search_failed", str(err))
        return
    checked = await asyncio.gather(*(_known_to_dmi(session, c) for c in found))
    connection.send_result(msg["id"], [c for c in checked if c])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "dmi_forecast/yr",
        vol.Required("lat"): vol.Coerce(float),
        vol.Required("lon"): vol.Coerce(float),
    }
)
@websocket_api.async_response
async def ws_yr(hass: HomeAssistant, connection, msg) -> None:
    """Return the YR (met.no) forecast normalised to hourly precipitation rates."""
    lat, lon = round(msg["lat"], 4), round(msg["lon"], 4)
    cache = hass.data[DOMAIN].setdefault("yr", {})
    hit = cache.get((lat, lon))
    if hit and time.monotonic() - hit[0] < YR_CACHE_SECONDS:
        connection.send_result(msg["id"], hit[1])
        return
    session = async_get_clientsession(hass)
    try:
        async with session.get(
            YR_URL,
            params={"lat": lat, "lon": lon},
            headers={"User-Agent": YR_USER_AGENT},
            timeout=TIMEOUT,
        ) as resp:
            resp.raise_for_status()
            raw = await resp.json()
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
        connection.send_error(msg["id"], "yr_failed", str(err))
        return
    points = [_yr_point(e) for e in raw["properties"]["timeseries"]]
    cache[(lat, lon)] = (time.monotonic(), points)
    connection.send_result(msg["id"], points)


def _yr_point(entry: dict) -> dict:
    data = entry["data"]
    inst = data["instant"]["details"]
    precip = span = symbol = None
    for key, hours in (("next_1_hours", 1), ("next_6_hours", 6), ("next_12_hours", 12)):
        block = data.get(key)
        if not block:
            continue
        if symbol is None:
            symbol = block["summary"]["symbol_code"]
        if precip is None and "precipitation_amount" in block.get("details", {}):
            precip = block["details"]["precipitation_amount"] / hours
            span = hours
    return {
        "time": entry["time"],
        "temp": inst.get("air_temperature"),
        "wind": inst.get("wind_speed"),
        "gust": inst.get("wind_speed_of_gust"),
        "dir": inst.get("wind_from_direction"),
        "precip": precip,
        "span": span,
        "symbol": symbol,
    }


@websocket_api.websocket_command(
    {vol.Required("type"): "dmi_forecast/forecast", vol.Required("city_id"): str}
)
@websocket_api.async_response
async def ws_forecast(hass: HomeAssistant, connection, msg) -> None:
    session = async_get_clientsession(hass)
    try:
        data = await _dmi(session, id=msg["city_id"])
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
        connection.send_error(msg["id"], "fetch_failed", str(err))
        return
    if not data:
        connection.send_error(msg["id"], "not_found", "City unknown to DMI")
        return
    connection.send_result(msg["id"], data)
