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

## Controls

| Key | Action |
| --- | --- |
| W / S | Lever: power and brake |
| Space | Emergency brake |
| D | Doors |
| B | Bell |
| C | Camera: cab, outside, seat, street |
| H | Lights |
| O | Autopilot |
| P | Pause |
| M | Sound |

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
| `js/world/` | City, ground, sky, weather, traffic |
| `js/` | Session, cameras, cab, sound, HUD, input, languages |
| `tools/serve.mjs` | Local web server |
| `tools/build_map.py` | OpenStreetMap extract to `data/map.json` (needs shapely) |
| `tools/blender/build_trams.py` | Builds the four tram models |
| `tools/blender/scene_steps.py` | Renders the eight-step scene |
| `tools/blender/side_views.py` | Side elevations at one scale |

## What is real and what is assumed

Track, stops, buildings and trees come from OpenStreetMap, heights from Open-Meteo. Vehicle length, weight, seats and power come from HEAG mobilo, Stadler and Wikipedia. Braking rates, boarding times and the acceleration of ST12 to ST14 were not found and are estimates; so is the power of ST15. `js/sim/vehicles.js` marks each one. Speed limits, signal timing, the timetable and the use of the Schloss loop by line 2 are made up for the game. The tram models are simplified and built from photographs and data sheets.

This is a private project. It is not affiliated with HEAG mobilo or Stadler.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). `data/map.json` is a derived database under the same licence.
- Elevation: [Open-Meteo](https://open-meteo.com/), CC BY 4.0.
- [three.js](https://threejs.org/), MIT.
