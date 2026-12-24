# Darmstadt Tram

Drive line 2 from Darmstadt Hauptbahnhof to the Schloss, in the browser. No install, no build step.

**[Website](https://davidsakbulut.github.io/darmstadt-tram/)** · **[Play](https://davidsakbulut.github.io/darmstadt-tram/play.html)** · German, English, Turkish

![ST15 on Luisenplatz at the blue hour](site/img/step8.webp)

## What is in it

- Four trams with their own length, weight, power and door times: ST12, ST13, ST14 and ST15.
- The real track from OpenStreetMap: Hauptbahnhof, Berliner Allee, Rhein-/Neckarstraße, Luisenplatz, Schloss. The tram turns on the track loop at the Schloss. Drive one way or the full round trip (4.2 km).
- Day, blue hour or night; clear, fog, rain or snow. Wet and snowy rails lengthen the braking distance.
- Tram signals, speed boards, passengers, traffic, a timetable and a score out of 100.
- An autopilot if you would rather watch.
- A second tram on the line: wait behind it. Hitting it or a car follows the laws of momentum and costs 20 points.

## Controls

| Key | Action |
| --- | --- |
| W / S | Lever: power and brake |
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
| `tools/blender/build_trams.py` | Builds the four tram models |
| `tools/blender/build_*.py` | Reduce the people, tree, car, bus and shelter models |
| `tools/stop_sheet.py` | Draws the timetable and poster on the stop sign texture (needs Pillow) |
| `tools/cut_sounds.sh`, `tools/cut_music.sh`, `tools/cut_voice.py` | Cut the sounds, music and announcements |
| `tools/blender/scene_steps.py` | Renders the eight-step scene |
| `tools/blender/side_views.py` | Side elevations at one scale |

## What is real and what is assumed

Track, stops, buildings and trees come from OpenStreetMap, heights from Open-Meteo. Vehicle length, weight, seats and power come from HEAG mobilo, Stadler and Wikipedia. Braking rates, boarding times and the acceleration of ST12 to ST14 were not found and are estimates; so is the power of ST15. `js/sim/vehicles.js` marks each one. Shelters, buses and road traffic are typical, not exact. Speed limits, signal timing, the timetable and the use of the Schloss loop by line 2 are made up for the game. The tram models are simplified and built from photographs and data sheets.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). `data/map.json` is a derived database under the same licence.
- Elevation: [Open-Meteo](https://open-meteo.com/), CC BY 4.0.
- [three.js](https://threejs.org/), MIT.
- Walking and seated people, driver: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) 2020 Microsoft, [MIT](models/people.LICENSE.txt), reduced and posed for this game.
- Models from Sketchfab, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), reduced in detail, recoloured or posed for this game:
  - Waiting people: [WIP - Lowpoly People - 2](https://sketchfab.com/3d-models/wip-lowpoly-people-2-4cf6f452719c4363bab5faddbc221391) by Loïc Norgeot
  - Trees: [Trees (low-Poly, 4k Tris / Tree)](https://sketchfab.com/3d-models/trees-low-poly-4k-tris-tree-6fad6d1b2d7e4b2187ea6e6a721606ff) by Sereib
  - Ash trees: [Low Poly Tree Scene Free](https://sketchfab.com/3d-models/low-poly-tree-scene-free-89daa5e21f0d4f08a59dba0d566e88bd) by Nicholas-3D
  - Stop signs: [HNV Haltestellenschild](https://sketchfab.com/3d-models/hnv-haltestellenschild-0fbdf20081a543f9886c165a6c183631) by iStanley, with new timetable, poster and stop names
  - Glass shelter: [Floating Garden Bus Shelter](https://sketchfab.com/3d-models/floating-garden-bus-shelter-cfdb4751ca884832bdc82977a9d4822f) by kruchu
  - Small shelter: [Abribus, Bus stop, bus station](https://sketchfab.com/3d-models/abribus-bus-stop-bus-station-ab3c98bf93de498bb45c129afa4c3ab3) by Configcars / maxipub
  - Buses: [City Bus - rigged](https://sketchfab.com/3d-models/city-bus-rigged-5236-36646fcf41da498ca24a02f4b6fb1d95) by Yo.Ri, [bus](https://sketchfab.com/3d-models/bus-c1371690104c47649df34180c0b5f7c1) by mamont nikita
  - Cars: [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by Comrade1280
  - Damaged car: [Destroyed Car 07 (Raw Scan)](https://sketchfab.com/3d-models/destroyed-car-07-raw-scan-916b51c7e5644eb2a6c9b3797ebb08cf) by Renafox
- Sounds in `sounds/`: short, processed cuts from Pixabay, uploaded by freesound_community ([bell](https://pixabay.com/sound-effects/city-tram-bell-29757/) by AmazingRolo, [doors](https://pixabay.com/sound-effects/city-rattley-tram-doors-30714/) and [cornering](https://pixabay.com/sound-effects/city-tram-cornering-23879/) by BeeProductive, [interior](https://pixabay.com/sound-effects/city-tram-inside-01-59670/) by Kneeless, [brakes](https://pixabay.com/sound-effects/city-tram-sound-brakes-49352/) by semenov_nick; also Tram Inside 02, tram ambient and tram), city traffic by tanweraman and storegraphic, [Pixabay Content License](https://pixabay.com/service/license-summary/). Do not redistribute them on their own.
- Music in `sounds/music/`: cuts of up to 100 seconds from Pixabay, by mfcc, monume, kulakovka, maksymmalko (two tracks), lnplusmusic and kulishov, same licence. Do not redistribute them on their own.
- Announcements in `sounds/voice/`: generated with [elevenlabs.io](https://elevenlabs.io/), voice "Emily E.- Announcements & IVR", free plan, for non-commercial use only.
