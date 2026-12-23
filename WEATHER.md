# Mississippi News Group live weather

An automatic weather dashboard for the existing Netlify website, with a dedicated 16:9 vMix browser display. Uses official NWS/NOAA weather feeds, U.S. Census boundaries, and MDOT's public camera snapshots. No paid weather API or browser API key is required.

## Open it

- Website: `https://mississippinewsgroup.com/weather`
- vMix: `https://mississippinewsgroup.com/weather/live`
- Alternate broadcast URL: `https://mississippinewsgroup.com/weather?broadcast=1`

For local preview, run `npm run dev:weather` from this repository, then open `http://127.0.0.1:4173/weather/live`. Node.js 20 or later is recommended. The preview uses the same weather handlers as Netlify and does not need npm dependency installation. Leave the terminal running while using the local URL.

## vMix setup

1. Choose **Add Input → Web Browser**.
2. Enter the `/weather/live` URL above (or the localhost URL on the same computer during development).
3. Set **Width 1920** and **Height 1080**. Set the vMix show/output to 1920×1080 as well.
4. Use browser zoom 100% and reset any input crop/position transformations. No custom CSS is needed.
5. Add the input to the show. The large panel automatically switches between radar, full-panel MDOT snapshots, warning summaries, watch summaries and regional forecasts. The ordinary show includes a city forecast, seven-day outlook and alert ticker. A radar hold opens more space for the map, and warning coverage gives the selected alert its own panel.

The broadcast view fills a 1920×1080 canvas, hides website controls, and scales proportionally to other 16:9 inputs. A differently shaped preview window gets letterboxing rather than cropping. CSS container units require a modern Chromium browser; use vMix's Chromium V115 or newer browser engine. The page is a browser source; vMix performs the video encoding/streaming.

## Presenter workflow

Open [the broadcast with controls](https://mississippinewsgroup.com/weather/live?studio=1) on the computer supplying video. Preview it before taking it live.

1. Use **Move controls to separate window** in a desktop browser and capture only the original weather window. The companion controls that window directly. An independently opened page has its own controls and show.
2. For a vMix Web Browser input, give the input keyboard focus. If pop-ups are unavailable, use the shortcuts below. The controls panel appears on the output whenever it is open. Press **H** to hide it before going live.
3. Select an alert by name. Confirm the event, areas, time, and latest radar scan. Read the selected NWS bulletin in the controls as needed. The output shows an excerpt and keeps the ticker active. Announce warnings using the official text.
4. Use **R** to stay on the current map without following a warning, or choose a county. Radar and alert updates continue. Choose **A** after presenting to return to the automatic show. If an urgent warning remains active, automatic coverage will continue to show it.

| Key | Action |
| --- | --- |
| H | Show or hide the controls on the output |
| A | Return to automatic coverage |
| W | Focus the highest-priority active warning |
| N or ] | Next warning |
| [ | Previous warning |
| R | Hold radar and stop scene, region and city rotation |
| B | Enlarge the broadcast map or restore the side panel |
| 0 | Show statewide radar |
| + or − | Zoom in or out |
| P | Pan by dragging the map |
| D | Draw on the map |
| Z or C | Undo a mark or clear the drawing |
| Space or L | Play or pause the loop, or show the latest scan |
| V | Switch between base velocity and the statewide mosaic |
| F | Toggle full screen where supported |

Select **Radar product** to use a single NOAA site for base velocity, reflectivity or a one-hour rainfall estimate. Confirm the site identifier, units and frame time on air. Velocity measures motion along the radar beam. A velocity signature alone cannot confirm a tornado. If station metadata becomes unavailable, the display returns to the mosaic. Verify any delayed radar or warning feed against [NWS](https://www.weather.gov/) and [official radar](https://radar.weather.gov/).

### Ready-to-use sources

| Purpose | Link |
| --- | --- |
| Unattended 16:9 program | [Automatic show](https://mississippinewsgroup.com/weather/live) |
| Select the top warning when available | [Warning coverage](https://mississippinewsgroup.com/weather/live?mode=warning) |
| Start with Tippah County | [County radar](https://mississippinewsgroup.com/weather/live?county=Tippah) |
| Start with North Mississippi radar and Tupelo forecast | [North Mississippi](https://mississippinewsgroup.com/weather/live?radar=north&city=tupelo&rotate=0) |

To display the automatic show on another site, open **Website and broadcast links** and choose **Copy embed**. Embedded displays disable presenter controls. A local presenter cannot change the views in independent embeds. Send the actual vMix program feed to viewers who should follow the presenter.

## Additional URL controls

| Parameter | Behavior |
| --- | --- |
| `city=biloxi` | Start with a specific configured city |
| `rotate=0` | Hold that city; weather still refreshes |
| `seconds=24` | Change city dwell time (10–120 seconds; default 18) |
| `cameras=0` | Turn off occasional cameras |
| `radar=tour` | Statewide + seven regional radar views (default) |
| `radar=coast` | Hold radar on north, delta, central, east, southwest, pinebelt, coast, or statewide |
| `radarseconds=24` | Dwell time for each radar view (10–120 seconds; default 24) |
| `scene=radar` | Hold the main panel on radar; alternatively camera, warnings, watches, or forecast. Omit for the automatic show. |

Example: `/weather/live?city=biloxi&seconds=24`. Selecting a region/city on the interactive page pauses city rotation; the Resume button restarts it.

## Coverage and behavior

24 forecast points are grouped into seven regions, in geographic rotation order:

- **North:** Southaven, Oxford, Tupelo, Corinth.
- **Delta:** Clarksdale, Cleveland, Greenville, Greenwood.
- **Central:** Jackson, Vicksburg, Kosciusko.
- **East:** Starkville, Columbus, Meridian.
- **Southwest:** Natchez, Brookhaven, McComb.
- **Pine Belt:** Hattiesburg, Laurel, Picayune.
- **Coast:** Bay St. Louis, Gulfport, Biloxi, Pascagoula.

Edit `weather/config.json` to change cities or groupings. Display temperatures are explicitly **forecasts**, not current observations. The seven-day rain percentage is the maximum available daytime/nighttime probability for each Central Time date. A missing daytime high, nighttime low or precipitation probability stays blank instead of being invented.

The default `/weather/live` show sequence is radar (48 seconds), warnings (20), an MDOT camera (15), radar (48), watches (20), and a regional forecast summary (25). Camera segments are skipped when disabled or unavailable. With current alert data, a Tornado, Severe Thunderstorm, Extreme Wind or Flash Flood Warning interrupts routine segments and holds the map on the highest-priority warning. Staff can select a different alert or hold a map manually. The alert feed continues to update during a hold. A selected warning follows an identified NWS replacement. When a selection expires, disappears or loses current data, the show returns to automatic coverage. A fixed `scene` URL suppresses automatic takeovers until the presenter explicitly returns to Auto.

Within radar segments, the map tours statewide, North, Delta, Central, East, Southwest, Pine Belt and Coast. The tour pauses while another main screen is showing. Regional maps request closer NOAA imagery with matching Mercator overlays. NOAA MRMS quality-controlled base reflectivity is a mosaic of multiple radar sites; it is not a velocity product or future-radar prediction. The player uses six advertised scans spanning approximately the last hour, including the newest, and displays the timestamp of the frame currently visible. Tour changes display the new region after loading its scans. A presenter change clears imagery from the previous area before revealing a different map extent. If imagery fails, check the radar status and frame time.

The alert list and ticker include statewide NWS messages. Affected areas may include places outside Mississippi in multistate bulletins. Solid outlines show supplied NWS polygons. Dashed outlines show affected Mississippi counties when an exact polygon is unavailable. A warning without usable geometry falls back to the state view. The event end is shown when the NWS supplies it. A bulletin expiration indicates when to expect an update and may occur before the hazard ends. Test messages, cancellations, future-effective messages and expired or ended alerts are excluded.

MDOT cameras appear briefly in the large main panel, leaving the forecast sidebar, alert summary, seven-day strip and ticker visible. Ten public camera locations cover Southaven, Tupelo, Greenville, Jackson, Vicksburg, Natchez, Hattiesburg, Gulfport, Biloxi and Pascagoula. Cameras matching active-alert county codes are shown first. With no current matches, the rotation covers all configured cameras. Alert matching is county-level and does not claim the camera itself is in an exact storm polygon. A delayed alert feed disables alert-based camera prioritization.

Cameras are **refreshed still snapshots**, not full-motion video. During their brief appearance, snapshots refresh every 10 seconds. The label gives the download time, not an unverified capture time. Failed images skip to the next main screen. MDOT can move cameras, interrupt feeds or return placeholder images; a successful JPEG response alone cannot prove the scene is current. The current URLs were read from MDOT's public camera viewers on October 9, 2026. Update `data/weather-cameras.json` from the listed MDOT source pages if a feed changes. Private credentials must never be added to that file. MDOT's documented developer license is for its alerts API; camera redistribution terms should be confirmed with MDOT before any use requiring a separate media agreement.

## Freshness, outages and cost

| Feed | Browser refresh | Shared server cache | Visible delayed state |
| --- | --- | --- | --- |
| NWS alerts | 30 seconds | Up to 30 seconds in process and 20 seconds at the CDN | Fetch failure or last successful check over 150 seconds old |
| NOAA radar metadata | 2 minutes | 60 seconds in process; 45 seconds CDN | Failed latest image, scan over 15 minutes old, or metadata check over 5 minutes old |
| NWS forecasts | Each minute for current region; refresh stale cache | 10 minutes in process; 5 minutes CDN | Fetch failure, retrieval over 30 minutes old, or issue time over 18 hours old |
| MDOT camera catalog | 30 minutes | 10 minutes CDN | Bad camera skips to next screen |

In-process caches coalesce duplicate requests. A stale fallback preserves its original retrieval time. Errors do not produce an all-clear alert message. Expired alerts are removed locally; weather automatically retries after outages. Radar imagery over 30 minutes old is hidden. Each feed fails independently.

NWS and NOAA are free public sources with rate limits and no uptime guarantee. Netlify function requests, bandwidth and radar traffic still count toward hosting and provider limits. The browser refreshes while the input is running. Keep the production computer awake and vMix running to continue streaming.

## Deploy on the existing website

1. Review and merge the weather branch into the production branch connected to this Netlify site, or deploy it as a preview first.
2. Keep the existing repository-root publish directory and `netlify/functions` function directory. The existing esbuild bundler includes the imported JSON files and shared model.
3. Verify `/weather`, `/weather/live`, `/.netlify/functions/weather-data?kind=alerts`, `/.netlify/functions/weather-station?site=kgwx` and `/.netlify/functions/weather-cameras` on the deployed URL.
4. Test the deployed broadcast URL in the actual vMix installation at 1920×1080 before using it on air.

The existing home page gains a Weather navigation link. No changes to existing RSS/advertising functions or domain/DNS settings are required. No production deployment or Netlify account access is implied by a local preview.

## Checks

- `npm run test:weather` — deterministic alert filtering, priority, expiry, radar time parsing, forecast date handling, cache fallback/coalescing, source allowlisting camera configuration checks, presenter transitions, map alignment and station product changes.
- `node scripts/check-weather-live.js` — opt-in network check of NOAA radar, NWS alerts and all 24 forecast locations.
- Browser QA at 1920×1080, mobile width, region/city navigation, alert dialog, radar controls and occasional cameras.

## Verified source references

- [NWS API documentation](https://www.weather.gov/documentation/services-web-api): forecasts, alerts, User-Agent identification, caching, free data and reasonable rate limits. `/points` mappings are rechecked daily.
- [NOAA radar services directory](https://opengeo.ncep.noaa.gov/geoserver/www/index.html) and [cloud GIS services](https://www.weather.gov/gis/cloudgiswebservices): MRMS mosaic WMS and radar products.
- [Census generalized 2025 states/counties](https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2025/State_County/MapServer): bundled state and county geometry in `weather/*.geojson`. This is map geography, not live weather.
- [MDOT public traffic map](https://www.mdottraffic.com/default.aspx?showMain=true): source camera viewers are included per camera in the catalog. [Developer information](https://www.mdottraffic.com/api.html) describes conditional alerts API access.
- [vMix Web Browser input guide](https://www.vmix.com/help28/WebBrowser.html): URL, explicit pixel dimensions and Chromium browser inputs.
- [User-supplied visual guide](https://www.youtube.com/watch?v=XJM9_uSJRIw): reviewed the Mississippi LIVE Weather Network livestream layout, using the radar/sidebar/seven-day/ticker composition as inspiration with MNG branding and independently obtained official data.

Hosting verification (October 9, 2026): `www.mississippinewsgroup.com` has a CNAME to `msnewsgroup.netlify.app`; the domain uses `ns1.bluehost.com` / `ns2.bluehost.com` nameservers. Live responses include `Server: Netlify`, `Cache-Status: Netlify Edge`, and `X-Nf-Request-Id`. No evidence of Cloudflare hosting was found. The public `app.js` matched this repository after whitespace normalization. The canonical domain, MNG assets and Netlify configuration also match. The signed-in Netlify project dashboard confirms this GitHub repository, production branch `main` at `8f1df8b`, and successful deploy previews for pull request #1.
