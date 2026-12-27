# DrinkXchange

[Deutsch](README.md) · [Release notes](RELEASE.md) · [GitHub](https://github.com/SawellD/DrinkXchange)

## Keep the live display awake

On HTTPS or localhost the visible live page requests a screen wake lock automatically. A green sun confirms it is active. Tap to toggle it for this view. Switching tabs releases the lock and returning requests it again. Tap a dim sun to retry after battery saver or a warning triangle for details. For public HTTP addresses on Windows, use [PowerToys Awake](https://learn.microsoft.com/en-us/windows/powertoys/awake) with Keep screen on enabled. Check the projector's own sleep timer separately.

DrinkXchange runs a drinks exchange for parties and events. Guests follow prices from their phones or a projector. Staff record sales in a browser. All devices connect to a single server with a SQLite database.

## Quick start

Install **Node.js 24** with npm. On Windows, double-click **DrinkXchange-Start.cmd**. It installs dependencies and builds the app on first launch. Keep the terminal open during the event.

Alternatively, run these commands from the project directory.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

| Page | Local address | Access |
| --- | --- | --- |
| Administration | [Settings](http://localhost:3070/admin) | Admin PIN |
| Point of sale | [Sales](http://localhost:3070/verkauf) | Counter PIN, counter QR code or admin PIN |
| Guests and projector | [Live board](http://localhost:3070/live) | Public, no navigation or exact sales figures |

Double-click or double-tap the lightning bolt at the top left of the live board to enter the admin PIN. A single tap does nothing. Select Back to return to the board.

**The default admin PIN is `333333`.** Sign in at `/admin`, open **System → Sprache / Language** and choose **English**. This changes the interface on every device. Custom names and messages are preserved.

Before providing access to others, open **System → Change admin PIN**. Enter the current PIN and the new six-digit PIN twice. The PIN must be different from all counter PINs. Other admin devices are signed out. The new PIN survives restarts, backup restores and resets.

## Set up an event

1. Open **Drinks & prices**. Add drinks, set prices and save. Enable **Active** to sell a drink and **Crash** to include it in special offers. Set decimal places to zero for whole tokens.
2. In **Counters**, create one name and a unique four- to eight-digit PIN per counter. Each counter represents one seller. Its PIN and QR code support simultaneous sign-ins. Sessions last up to twelve hours. Disabling a counter signs out all its devices and invalidates the QR code. Re-enabling it keeps the PIN and creates a new QR code.
3. **Design** and **Show** control the theme, indicator, logo, ticker, welcome and farewell messages. The rule explanation follows your round length and selected indicator.
4. In **Schedule**, enter the event name, doors opening time, exchange start and closing time. Select the next date if closing after midnight. Times use the scheduling device’s time zone. Guests see a countdown when doors open. At the start, the previous event is archived and the new event starts with zero sales. An immediate start is also available.
5. Under **Controls → Guest QR code**, choose the server address guests can reach from their phones and save the PNG. Use the actual LAN address, such as `http://192.168.1.50:3070`, or your public HTTPS address. Only display the guest code publicly. Counter codes grant sales access.

New installations start empty. **Controls → Restart test** loads sample data and archives the current event.

## Rounds and sales

During an event, use the **Availability** switches on the admin dashboard to mark drinks sold out or available across all counters. This blocks new sales and offers and ends any running offer for that drink. Existing receipts are preserved. All active drinks are available again when the next event starts.

The board uses Server-Sent Events and falls back to polling automatically. Preview the countdown and price change in the show settings.

By default, every 30 minutes the least sold eligible drink goes on sale for 10 minutes. Ties favour the drink that has waited longest for an offer. Remaining ties are random. No sales means no offer. An automatic offer must fit completely before closing.

For a start at 20:00 and closing at 02:00 the first evaluation is at 20:30 and the last at 01:30. The farewell appears after the last offer. Staff can continue selling at regular prices.

Sellers can correct or void their counter’s sales during the open round. Admins can also edit earlier rounds of the current event under **Counters → Sales**. Corrections use the original unit price. **Statistics** includes a CSV export.

## Docker Compose and Portainer

On a Linux host with Docker Engine and Compose, run the following in the repository directory.

```sh
docker compose up -d --build
docker compose ps
docker compose logs -f drinkxchange
```

Docker uses **port 3000**. Open `http://SERVER:3000/admin`. The image builds from source. The named volume `drinkxchange_data` persists data across container replacements. To stop the stack use `docker compose down`. Adding `-v` also deletes its volume.

After publishing the repository, use **Stacks → Add stack → Repository** on a Docker Standalone host that supports building from source.

| Field | Value |
| --- | --- |
| Name | `drinkxchange` |
| Repository URL | `https://github.com/SawellD/DrinkXchange` |
| Repository reference | `refs/heads/main` if the default branch is main |
| Compose path | `docker-compose.yml` |
| Environment variable | Set `DX_ADMIN_PIN` to a private six-digit initial PIN |

Select **Deploy the stack**. Portainer needs read access to the repository. The build requires the full source tree.

For cloud hosting, set a private initial PIN before first deployment. `DX_ADMIN_PIN` applies only when the admin account is first created. Subsequent changes are made in the app. On Oracle Cloud restrict access to port 3000 to your own IP during setup. Use HTTPS through a reverse proxy for public access. The app itself uses HTTP. Run one instance per database.

## Backups, updates and development

- **Backups** keeps the latest 96 automatic backups at 15-minute intervals. Manual backups remain until deleted. Restoring replaces event data and saves the previous state first.
- Backups exclude PINs, counter logins and sessions. For a full migration, stop the server and securely copy the entire `database/v2/` directory, including `counter.key`, or the whole Docker volume.
- Deleting a counter preserves its past sales. **Backups → Reset to an empty setup** requires typing `CLEAR` and removes events, sales, counters and settings. The admin PIN and backup files remain.
- Before updating, back up your data. Stop the local server, update the source and rerun the quick start commands. For Docker, rebuild with the same stack name and volume. Local data is separate from the Docker volume.
- `src/pages/` contains the UI entry point and API, `src/components/` the interface components, `src/lib/` application logic and translations, and `src/styles/` visual styles. Run `npm test` for the tests in `tests/`. Use `npm run dev` for development on port 3070.
