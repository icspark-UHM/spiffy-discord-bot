<div style="display: flex; align-items: center;">
  <img alt="spiffy dog" src="docs/assets/spiffy_transparent.webp" width="100" style="margin-right: 16px;">
  <h1 style="margin: 0;">Spiffy: Discord Bot for Double-Blind Chats</h1>
</div>

> Discord bot that provides a double-blind chat service for connecting Mentors with Students to avoid direct one-on-one
> chats

## Quickstart

> [!IMPORTANT]
> Prior to launching the bot, ensure you have created a Discord Application and generated a token. If not,
> see [here](docs/discord.md) for details

1. Save Discord Token to a `.env` file

```
TOKEN=<your token here>
```

2. Create a `.config.yaml` file

Copy the [config.example.yaml](config.example.yaml) into a new `.config.yaml` file.

User IDs can be found when Developer Mode is enabled in Discord (User Settings > Advanced > Developer Mode),
right-clicking a user, and selecting `Copy User ID`.

The IDs can be added to the config like so:

```yaml
mentors:
  mentor_alias_1: '<Discord ID Here>'
  ...
```

**Do not commit your config file**

> [!NOTE]
> Spiffy cannot DM users outside the servers its in. Ensure all mentor IDs are in the server. Participants must also be
> in the server.

3. Build the image

```bash
docker build -t spiffy .
```

4. Run the container

```bash
docker run --rm --env-file .env -v "$(pwd)/.config.yaml:/app/.config.yaml" spiffy
```

Include `-d` before `spiffy` if you wish to run it in the background

Add `-e NODE_ENV=DEBUG` before `spiffy` if you wish to run in debug mode

See [Inviting the Bot to Your Server](docs/discord.md#inviting-the-bot-to-your-server) for details on inviting the bot
to a server

See [Getting Started with Spiffy!](docs/spiffy.md#getting-started-with-spiffy) for usage details and features

## Local Deployment

Steps for deploying locally for development and testing

**Pre-requisites**

- npm v11.5.2
- npx v11.5.2
- node v24.5.0

1. Install dependencies

```bash
npm ci
```

2. Save Discord Token to a `.env` file

```
TOKEN=<your token here>
```

3. Create a `.config.yaml` file

Copy the [config.example.yaml](config.example.yaml) into a new `.config.yaml` file.

**Do not commit your config file**

4. Launch the bot

```bash
npm run dev
```