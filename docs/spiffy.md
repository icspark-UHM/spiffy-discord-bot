# Getting Started with Spiffy!

> [!NOTE]
> Spiffy cannot DM users outside the servers its in. Ensure all mentor IDs are in the server. Participants must also be in the server.

## As a Mentor
Spiffy will randomly message one of the mentors set in the config file when a participant DMs Spiffy:

<img src="assets/spiffy/1_spiffy_help_request.png" alt="spiffy help request dm">

Typing 'yes' will accept the request. Once accepted, Spiffy will send the original question and connect you to the participant.

<img src="assets/spiffy/2_spiffy_accept.png" alt="spiffy accept request dm">

By default, there is a one-minute timeout in which if the mentor does not accepted, the Spiffy will DM someone else

<img src="assets/spiffy/3_spiffy_accept_timeout.png" alt="spiffy timeout request dm">

Once the chat is finished, type `!spiffy-end` to end the conversation and notify the Spiffy that the mentor is available to help someone else.

<img src="assets/spiffy/4_spiffy_mentor_chat.png" alt="spiffy mentor example chat">


### Nudges and Stale Chats

If you forget to end the chat, Spiffy will first give you a nudge after **at least 3 minutes** of inactivity to remind you to end the chat. Sending a message will reset the nudge and mark the chat as active.

<img src="assets/spiffy/5_spiffy_mentor_nudge.png" alt="spiffy nudge mentor">

If after a nudge and **at least five minutes** of inactivity, Spiffy will automatically end the chat.

<img src="assets/spiffy/6_spiffy_mentor_timeout.png" alt="spiffy timeout mentor">

## As a Participant

DMing Spiffy with any text (help, question, etc) will notify the participant that Spiffy is looking for a mentor.

<img src="assets/spiffy/7_spiffy_parp_dm.png" alt="spiffy parp dm">

Once a mentor is found, Spiffy will let the participant know

<img src="assets/spiffy/8_spiffy_parp_connected.png" alt="spiffy parp connected">

After the mentor ends the chat, either command or timeout, the participant will be notified.

<img src="assets/spiffy/9_spiffy_parp_end%20chat.png" alt="spiffy parp end">


## Transparency

To ensure transparency, all messages between mentors and participants are logged for external review if need.

<img src="assets/spiffy/10_spiffy_logs.png" alt="spiffy chat logs">
