# Darmstadt Tram

Drive a Darmstadt tram in the browser: lines 1 and 7 all the way to Eberstadt, lines 9 and 10 to Griesheim, lines 3 and 7 to Lichtenbergschule, line 2 to the Schloss. No install, no build step.

**[Website](https://darmstadt.pages.dev/)** · **[Play](https://darmstadt.pages.dev/play)** · Trailer: [Deutsch](https://www.youtube.com/shorts/-jPi071NyvM), [English](https://www.youtube.com/shorts/ekHUkeEnc8A), [Türkçe](https://www.youtube.com/shorts/WCuOeRHHn1U)

The game speaks German, English and Turkish.

![ST15 on Luisenplatz at the blue hour](site/img/step8.webp)

## What is in it

- Four trams with their own length, weight, power and door times: ST12, ST13, ST14 and ST15.
- Buses, among them an articulated one, and cars that stop at red and brake for trams.
- The real track from OpenStreetMap. Drive one way or the full round trip.
  - Line 2: Hauptbahnhof, Berliner Allee, Rhein-/Neckarstraße, Luisenplatz, Kongresszentrum, Schloss.
  - Line 3: Hauptbahnhof, Kirschenallee, Kasinostraße, Klinikum, Willy-Brandt-Platz, Luisenplatz, Schloss, then uphill through Schulstraße, Heinrichstraße, Goethestraße, Freiberger Platz, Orangerie, Knabenschule and Ludwigshöhstraße to Lichtenbergschule. Five kilometres, partly on a single track.
  - Line 1: Hauptbahnhof, Berliner Allee, Rhein-/Neckarstraße, then 15 stops south to Eberstadt Frankenstein. About nine kilometres; the trams turn on the track around the depot hall.
  - Line 9: Schloss, Luisenplatz, Rhein-/Neckarstraße, Berliner Allee, TZ Rhein Main, Maria-Goeppert-Straße, Waldfriedhof, Otto-Hesse-Straße, then the line 10 stops to Platz Bar-le-Duc. In the game it turns on the loop around the Schloss; the real line goes on to Böllenfalltor. West of Hauptbahnhof it crosses the lowered railway yard on the Rheinstraße bridge.
  - Line 10: Hauptbahnhof, TZ Rhein Main, then non-stop through the forest to Flughafenstraße, Sankt Stephan, Kantstraße, Wagenhalle, Hans-Karl-Platz/Am Markt and Platz Bar-le-Duc in Griesheim. Two motorways pass below the tracks, two roads above them; the last 600 m are single track, shared with lines 4 and 9, and end in a loop. The track around the old depot hall is open for special rides.
  - Line 7: from Lichtenbergschule to the Schloss like line 3, then Luisenplatz, Rhein-/Neckarstraße and the same way to Eberstadt.
- Eberstadt with its main street, the Katharinenstraße stop built after the real one and the depot with parked trams. On the way: the woods and the slope at Marienhöhe, the cemetery, garden walls and hedges, the stretch where cars share the rails, and the Modau stream under its bridge.
- Free drive (Sonderfahrt) with two historic trams: car 57 (1925) with its trailer and the articulated ST7 (1961): at each switch you choose left, straight or right. Tracks that leave the map are closed.
- One tram of every line, 1 to 10, runs on the same tracks. Lines 4, 5, 6 and 8 come in from the edge of the map and return later, most of them in the other direction.
- Day, blue hour or night; clear, fog, rain or snow. Wet and snowy rails lengthen the braking distance.
- Tram signals, speed boards, passengers, traffic, a timetable and a score out of 100.
- An autopilot if you would rather watch.
- Other trams on the track: wait behind them. Hitting one or a car follows the laws of momentum and costs 20 points.

## Controls

| Key | Action |
| --- | --- |
| W / S | Lever: power and brake |
| Q or ← / X / E or → | Free drive: next switch left, straight, right |
| Space | Emergency brake |
| D | Doors |
| B | Bell |
| C | Camera: cab, outside, seat, street |
| H | Lights |
| V | Wipers |
| O | Autopilot |
| P | Pause |
| M | Sound |
| N | Music |

The lever and the buttons on screen also work by touch.

## Run it locally

You need Node 22 or newer:

```
npm start
```

Then open `http://localhost:8140/`. Tests:

```
npm test
npm run coverage
```

## How the picture is made

The same eight steps in Blender and in the game: model, base colour, texture, shading, lighting, fog, rain or snow, post-processing.

| Path | Content |
| --- | --- |
| `js/sim/` | Physics, limits, signals, scoring, autopilot. Pure functions, no graphics, covered by tests |
| `js/world/` | City, ground, sky, weather, trees, people, traffic |
| `js/` | Session, cameras, cab, sound, HUD, input, languages |
| `tools/serve.mjs` | Local web server |
| `tools/build_map.py` | OpenStreetMap extract to `data/map.json` (needs shapely) |
| `tools/streets.py` | Car lanes, junctions and kerbs for the map |
| `tools/blender/build_trams.py` | Builds the four line trams |
| `tools/blender/build_w57.py` | Build car 57 with its trailer |
| `tools/blender/build_st7.py` | Build the articulated ST7 |
| `tools/site_map.mjs` | Draw the route map on the website |
| `tools/stamp.mjs` | Add content versions to file addresses, run before every release |
| `experimental/11/`, `play-11.html` | Fictional trial Linie 11 to Pfungstadt with its own map; the normal game never loads these files |
| `tools/build_map.py --line11`, `tools/stamp11.mjs` | Build the Linie 11 map and page; run `stamp11.mjs` after `stamp.mjs` |
| `tools/free_net.py` | Track network and switches for the free drive |
| `tools/blender/build_*.py` | Reduce the people, tree, car, bus and shelter models |
| `tools/stop_sheet.py` | Draws the timetables on the stop sign texture (needs Pillow); the network map is drawn in `js/world/network.js` |
| `tools/cut_sounds.sh`, `tools/cut_sounds.py`, `tools/cut_music.sh`, `tools/cut_voice.py` | Cut the sounds, music and announcements |
| `tools/blender/scene_steps.py` | Renders the eight-step scene |
| `tools/blender/side_views.py` | Side elevations at one scale |
| `tools/net_map.mjs` | Network map of all playable lines on the website |

## What is real and what is assumed

Track, stops, buildings and trees come from OpenStreetMap, heights from Open-Meteo. Vehicle length, weight, seats and power come from HEAG mobilo, Stadler and Wikipedia. Braking rates, boarding times and the acceleration of ST12 to ST14 were not found and are estimates; so is the power of ST15. `js/sim/vehicles.js` marks each one. Car 57 is drawn from photographs; its dimensions, weight and power are assumed. Shelters, buses and road traffic are typical, not exact. Speed limits, signal timing, the timetable and the use of the Schloss loop by line 2 are made up for the game. The tram models are simplified and built from photographs and data sheets.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). `data/map.json` is a derived database under the same licence.
- Elevation: [Open-Meteo](https://open-meteo.com/), CC BY 4.0.
- [three.js](https://threejs.org/), MIT.
- Walking and seated people, driver: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) 2020 Microsoft, [MIT](models/people.LICENSE.txt), reduced and posed for this game.
- Trees: grown with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, [MIT](models/trees.LICENSE.txt); bark from [ambientCG](https://ambientcg.com/), CC0.
- Models from Sketchfab, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), reduced in detail, recoloured or posed for this game:
  - Waiting people: [WIP - Lowpoly People - 2](https://sketchfab.com/3d-models/wip-lowpoly-people-2-4cf6f452719c4363bab5faddbc221391) by Loïc Norgeot
  - Stop signs: [HNV Haltestellenschild](https://sketchfab.com/3d-models/hnv-haltestellenschild-0fbdf20081a543f9886c165a6c183631) by iStanley, with new timetable, network map and stop names
  - Glass shelter: [Floating Garden Bus Shelter](https://sketchfab.com/3d-models/floating-garden-bus-shelter-cfdb4751ca884832bdc82977a9d4822f) by kruchu
  - Small shelter: [Abribus, Bus stop, bus station](https://sketchfab.com/3d-models/abribus-bus-stop-bus-station-ab3c98bf93de498bb45c129afa4c3ab3) by Configcars / maxipub
  - Buses: [City Bus - rigged](https://sketchfab.com/3d-models/city-bus-rigged-5236-36646fcf41da498ca24a02f4b6fb1d95) by Yo.Ri, [bus](https://sketchfab.com/3d-models/bus-c1371690104c47649df34180c0b5f7c1) by mamont nikita
  - Articulated bus: [A long City Bus (FULL INTERIOR)](https://sketchfab.com/3d-models/a-long-city-bus-full-interior-43d21ebcf51f45da9da0ccb0e6aad19a) by Mixmamo.studio, exterior only
  - ST7: uses the body of [Tatra t3 tram](https://sketchfab.com/3d-models/tatra-t3-tram-479379ebb46e452ab9b1d8afc61b6faa) by Randonavt, cut into two sections, rebuilt and repainted
  - Cars: [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by Comrade1280
  - Damaged car: [Destroyed Car 07 (Raw Scan)](https://sketchfab.com/3d-models/destroyed-car-07-raw-scan-916b51c7e5644eb2a6c9b3797ebb08cf) by Renafox
- Sounds in `sounds/`: short, processed cuts from Pixabay, uploaded by freesound_community ([bell](https://pixabay.com/sound-effects/city-tram-bell-29757/) by AmazingRolo and [cornering](https://pixabay.com/sound-effects/city-tram-cornering-23879/) by BeeProductive, [brakes](https://pixabay.com/sound-effects/city-tram-sound-brakes-49352/) by semenov_nick; also tram ambient, tram, Inside Train Between Two Stations, Jubilee Line Train Arriving and Train Door Closing Signal), city traffic by tanweraman and storegraphic, [Pixabay Content License](https://pixabay.com/service/license-summary/). Do not redistribute them on their own.
- Cat in `models/cat.glb`: original model, sculpted by `tools/cat_model.py`; its [meow](https://pixabay.com/sound-effects/cat-meow-sound-383823/) is a short cut from Pixabay by virtual_vibes.
- Music in `sounds/music/`: cuts of up to 100 seconds from Pixabay, by mfcc, monume, kulakovka, maksymmalko (two tracks), lnplusmusic and kulishov, same licence. Do not redistribute them on their own.
- Announcements in `sounds/voice/`: generated with [elevenlabs.io](https://elevenlabs.io/), voice "Emily E.- Announcements & IVR", free plan, for non-commercial use only.
