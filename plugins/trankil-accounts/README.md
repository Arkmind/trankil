# Trankil · Accounts

Accounts for the people who use your degoog. A person button in the header opens a small window to sign in, change a password or sign out. Trankil · AI mode can then be kept to people with an account, or to the accounts you list.

degoog itself has one login, the settings password. An account is not that: it never opens degoog's settings, and it doesn't make a search page private.

## Setup

1. Set a settings password in degoog (`DEGOOG_SETTINGS_PASSWORDS`). Without one, degoog treats every visitor as the owner, so anyone could manage the accounts and use AI mode.
2. Install **Trankil · Accounts** from the Trankil repository (**Settings → Store**) and sign in to degoog's settings.
3. On the home page, press the person button. **Accounts** lists the accounts and lets you add one, give it a new password or delete it. Pass the first password on; its owner can change it once signed in.

| Setting | What it does |
| --- | --- |
| Who can create an account | **Only you** (the default) or **Anyone** who can open this degoog |
| Stay signed in for (days) | 1 to 365, 30 by default |

If you let anyone sign up, turn on degoog's rate limit (**Settings → Server**): it is what slows down a script that creates accounts.

## Keep AI mode to accounts

In **Settings → Plugins → Trankil · AI mode**, **Who can use it** gains two choices while this plugin is on:

- **Anyone with an account**. If anyone can sign up, that is anyone who does.
- **Only the accounts I list**, with the usernames in **Accounts allowed** (**Add an account** picks from the ones you have). Create an account before you list it, so nobody else can take the name.

People signed in to degoog's settings can always use AI mode. Everyone else doesn't see it, and the server refuses their questions. If you switch this plugin off or remove it, those two choices let in only you until you pick another one.

An account opens the chat, not your private data: widgets that answer only people signed in to degoog, such as Seedy, stay closed to it.

## What is stored

Everything is in `trankil-accounts.json` in degoog's data folder, readable by degoog's user only:

- usernames, the date each account was made, and passwords hashed with argon2id;
- sessions, as a hash of the cookie and its end date. No IP address, no browser, no searches;
- the names of deleted accounts, so a stranger can't sign up under one that is still on your list. You can create them again yourself.

Back the file up with the rest of the data folder. If it is damaged, nobody can sign in and the plugin leaves it as it is, so you can repair or restore it.

The cookie (`trankil-account`) can't be read by scripts, is never sent from another site, and only travels over HTTPS when degoog is served over HTTPS.

After 10 wrong passwords, a username waits up to 15 minutes. Someone who knows a username can cause that wait on purpose; people already signed in are not affected.
