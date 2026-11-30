# daily-color-hue

Puts the day's color from [daily-color](https://github.com/druewilding/daily-color) in a Philips Hue scene, so your lights can show it too.

It makes a scene called **Daily colour** in the room you choose, with every color light at full brightness. Each time it runs, the scene gets that day's color. The lights don't change by themselves: turn the scene on in the Hue app, with a switch or by voice when you want it.

## Install

You need [Node.js](https://nodejs.org) 24 or newer, and a computer on the same network as your Hue bridge.

```bash
npm install --global daily-color-hue
```

That gives you the `dailyhue` command. Or run it without installing, using `npx daily-color-hue` wherever it says `dailyhue` below.

## Use

```bash
dailyhue
```

The first time, it:

1. finds your Hue bridge (or asks for its IP address, which the Hue app shows under Settings → Bridges)
2. asks you to press the button on the bridge, so it can get an app key
3. lists the rooms with color lights and asks which one to use
4. makes the Daily colour scene there

After that, running it updates the scene to the day's color. To choose another room or bridge:

```bash
dailyhue setup
```

To see another day's color, put it in the scene with `--date`. Run it again without `--date` to go back to today's color:

```bash
dailyhue --date tomorrow
dailyhue --date 2027-01-01
```

## Good to know

- White-only lights are in the scene too, on at full brightness, because the bridge wants every light in the room in a scene. It says which ones.
- Lights you add to the room later are put in the scene the next time it runs.
- If you delete the scene, it makes a new one.
- Gray days show as white, because the lights are always at full brightness, and every bulb has some colors it can't quite reach.
- The settings, including the app key, are kept in `~/.config/daily-color-hue/config.json`. Anyone on your network who has the key can control your lights.

## Develop

```bash
npm install
npm start
npm test
```

Pass options to `npm start` after `--`, like `npm start -- --date tomorrow`.
