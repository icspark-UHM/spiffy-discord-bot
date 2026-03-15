# Registering a Discord Bot

**Last Updated:** 3/14/26

Before launching spiffy or any Discord Bot, it must first be registered within Discord's applications portal in order to
get a deployment key.

**Pre-requisites**

- Discord Account
- Permission to add Bots to server

## Generating the Bot Token

1. Go to the Discord Application page [here](https://discord.com/developers/applications). You will need to log in
2. Create a new Application and name the bot (in this case spiffy)

<img src=assets/discord/1_new_application.png alt="new application">

After creating the application, you can set additional images, descriptions, etc about the project.

3. On the left-hand panel, select the 'Bot' tab

<img src="assets/discord/2_bot_tab.png" alt="bot tab">

Here you can set the bot profile picture and username if you so choose

4. Under `Message Content Intent`, enable the bot switch.

<img src="assets/discord/3_enable_message_content_intent.png" alt="enable message content intent">

This allows the bot to read the content of messages.

5. Just above `Authorization Flow`, click the `Reset Token` button and copy and paste the token in a `.env` file

<img src="assets/discord/4_generate_new_token.png" alt="generate new token">

The bot has now been registered. Use this token when launching the bot

## Inviting the Bot to Your Server

1. On the left-hand panel, select the 'Installation' tab

<img src="assets/discord/6_installation_tab.png" alt="install tab">

2. Under `Installation Contexts`, uncheck `User Install`

<img src="assets/discord/7_disable_user_install_context.png" alt="disable user install">

This will prevent users from adding this bot as an app and only invite to servers.

3. Under `Default Install Settings`, add the `bot` to `Scopes` and `Read Message History` and `Send Messages`
   to `Permissions`

<img src="assets/discord/8_set_default_install_settings.png" alt="set required permissions">

These are the permissions spiffy needs to function.

Best practice is
the [principle of least privilege](https://www.cloudflare.com/learning/access-management/principle-of-least-privilege/),
meaning the bot only has the permissions it absolutely needs. Future features may require adding or removing
additional permissions.

4. Under the `Install Link` copy the installation link and paste the updated url into any browser

<img src="assets/discord/9_install_link.png" alt="install link">

**Make sure the account you are logged in as is the same as the one used to create the bot**

After logging in, you will be able to invite the bot to desired servers