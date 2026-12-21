# Let Go

A tentacle strategy game turned inside out, for mindfulness and stress relief.

The nodes are your worries. A calm light reaches out and takes them one by one,
and **calm always wins**. You cannot lose.

## How to play

| You can | What happens |
| --- | --- |
| Do nothing | Calm releases every worry by itself |
| Tap a worry, or press space | It loses beads, most when you tap as you breathe out |
| Drag from a worry to another worry | You feed it beads |
| Drag from a worry to a blue circle | You wear it down and can take it back |
| Swipe across your own tentacle | You let go, and the beads it cost come back |
| Press Escape | Pause |

## Your own words and sound

On the first screen, 12 common worries are already filled in, each with a release
message and a strength. Edit, remove or
replace any of them. Each row has a worry, an optional message to see when it is
released, and a strength from 1 to 10.

### Beads and strength

- Every circle shows the beads inside it, 100 at most. Red worries are yours;
  blue circles belong to the calm.
- A worry starts with 20 to 30. Strength is how fast it multiplies: 0.08 beads a
  second for each point. It never stops, but runs at half pace while a calm
  tentacle is on it.
- Your tentacle costs one bead for every 40 units of length, then sends 7% of
  the circle's beads each second (3 at most) while the circle goes on
  multiplying, so its number settles instead of running out. The beads go into a
  worry to feed it, or against a blue circle. A worry always keeps its last bead.
  Tentacles stay until you swipe them. Cutting one, or pointing it somewhere else,
  returns what its length cost; beads it already sent stay where they went.
- A blue circle worn down to nothing is your worry again, with 10 beads. The
  first calm light can never be taken.
- Blue circles multiply too. After 40 seconds the calm surges: blue circles
  multiply, and calm tentacles drain, faster and faster without limit, so sooner
  or later you cannot keep up.
- Tapping a worry as you breathe out releases 3 beads (1 otherwise).
- Strength also ranks the worries. A level with fewer circles keeps the
  strongest, so the last level holds your strongest one.

A worry you remove does not come back, so with fewer than 12 rows the early
levels have fewer circles. Reload the page to get the built-in list back.

A worry holds up to 32 characters and a message up to 60. If you rename a worry,
check its message too. A worry with an empty message gets a general one. If you like, also paste a link to an audio file.
**Copy share link** puts all of it into a link to send to someone else. They see
the words and messages first and can decline.

- The sound link must start with `https://` and point at the audio file itself,
  such as an `.mp3`. Pages like YouTube or Spotify will not play. The file stays
  wherever it is hosted; if it moves, the built-in sound plays instead.
- Anyone with a share link can read its words and messages. They sit after the `#`, which the
  browser does not send to the web server.
- Playing a shared sound contacts the site that hosts it.
- Share links work for others once the game is online.

## After each level

A chart shows **holding on** across the levels you have played: the share of each
level you spent holding. It is measured in the game and not smoothed or adjusted,
so it can go up as well as down. It is not a measurement of stress. The history
lasts only while the tab is open.

Nothing you type is saved. Only the numbers of completed levels are stored in
your browser.

## Usage counts

The hosted game sends counts to [PostHog](https://posthog.com). To use your own
project:

1. Create a free project in the EU region.
2. Put its project token in `TOKEN` at the top of `js/stats.js`. For a US
   project, change `HOST` too. The token is meant to be public.
3. In PostHog's project settings, turn on **Discard client IP data**. Leave
   cookieless mode off: it removes location.

To turn counts off, set `TOKEN` to `YOUR_PROJECT_TOKEN`. Nothing is sent from
`localhost` or from a file opened on your computer. While counts are on, the
first screen says what is collected. No worry or message text is sent, and no
cookies are set, so a returning visitor counts as a new one. Ad blockers will
stop some events. If people in the EU or UK will play, check whether you need
their consent.

| Event | Properties |
| --- | --- |
| `screen_time` | `screen` (`intro`, `shared`, `levels`, `level`, `play`, `pause`, `done`), `level`, `seconds` in view |
| `worries` | `kept`, `tweaked` (message or strength changed), `renamed`, `added`, `removed`, `own_messages`, `strengths`, `from_link`, `has_sound` |

For time spent, sum `seconds` broken down by `screen`. For location, break down
by country name. When `from_link` is true the words came from someone else, so
leave those out when counting what people change.

## The ten levels

Each level has fewer worries, less movement and a slower pace than the one
before, with a longer or equal out-breath.

Storm, Downpour, Wind, Drizzle, Tide, Shore, Meadow, Lantern, Moonlight, Stillness

## Run it

Open `index.html` in a browser. There is no build step and nothing to install.

## Host it on GitHub Pages

1. Create a repository on GitHub and push this folder to its `main` branch.
2. In the repository, open **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`.
4. After a minute or two the game is at `https://<your-username>.github.io/<repository-name>/`.

## Change it

| File | Contains |
| --- | --- |
| `js/levels.js` | Level names, text, colours, pace and breathing pattern |
| `js/sim.js` | Rules |
| `js/game.js` | Drawing, input and screens |
| `js/audio.js` | Built-in sound, and playing a linked file |
| `js/share.js` | Share links |
| `js/progress.js` | The chart and summary after each level |
| `js/flashes.js` | The large release messages and their timing |
| `js/stats.js` | Usage counts |

Test the rules with Node 18 or newer:

```
node --test
```

The tests play every level four times (only watching, taking circles back,
feeding worries, and pushing at the first light) and check that calm always wins.

## A note

This is a game for a quiet moment, not a treatment. If things feel too heavy to
carry, please talk to someone you trust, a professional, or a local crisis line.
