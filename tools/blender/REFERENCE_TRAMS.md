# Darmstadt modern tram reference notes

The simulator's vehicle meshes are independently constructed in Blender. ST12–ST15 preserve the game-facing articulated GLB node contract (`modN`, `bogieN`, `bellowN`, `doorN_f/r`, `glass_front`, destination and cab controls). World scale is metres. The folded/raised contact height in the simulator is an intentional 5.52 m gameplay convention.

| Vehicle | Main technical basis | Geometry choices |
| --- | --- | --- |
| ST12 | HEAG fleet, technical data and 9115 Bursa photos | 27.085 m incl. couplers, 2.410 m wide, 3.29 m body height, 0.90 m high floor and 5 doorways; 62 seats. The stand-alone generator is build_st12_revised.py. |
| ST13 | HEAG fleet and LHB NGT8D technical data | 27.831 m incl. couplers, 2.400 m width, 3.464 m reference height; 0.30 m entrance, 0.35 / 0.587 m passenger floor; 590 / 410 mm wheels and 1.8 / 1.2 m axle spacing; 7.625 / 4.550 / 7.625 m bogie-centre spacing. Original livery, angular orange light panel, pink handrails. 73 seats (HEAG fleet data). |
| ST14 | HEAG fleet and NGT8D technical data | 27.831 m incl. couplers retained (sources disagree); 2.400 m width, 3.485 m reference height; 0.30 m entrance, 0.35 / 0.585 m passenger floor; 590 / 410 mm wheels and distinct axle spacing. Almond-shaped lights, aluminium rails and HVAC details; 74 seats (HEAG fleet data). |
| ST15 | Stadler TI_HEAG0324de (2024), page 2 | 43.950 m length, 2.400 m width, 3.600 m height; 0.28 m entrance, 0.45 m bogie floor platforms, 650 mm wheels. Five modules and six bogies; positions measured from the published side elevation. 97 standard seats + 3 parent-child seating positions; game capacity remains HEAG's 97/171. |

Source URLs:
- HEAG mobilo fleet: https://www.heagmobilo.de/wer-wir-sind/unsere-fahrzeuge/
- LHB NGT8D dimensions: https://www.strassenbahn-online.de/Betriebshof/LF050/NGT8D_Technische_Daten/index.html
- ST12 technical data: https://trampicturebook.de/tram/astolfi/darmstadt/data-st12.php
- ST14 technical data: https://trampicturebook.de/tram/astolfi/darmstadt/data-st14.php
- ST13 / ST14 photographs: https://www.strassenbahn-online.de/Betriebshof/LF050/NGT8D_Darmstadt/index.html and https://www.bahnbilder.de/bild/deutschland~strassenbahn~darmstadt/1045172/heag-mobitram-st13-wagen-9866-am.html and https://www.bahnbilder.de/bild/deutschland~strassenbahn~darmstadt/1045171/heag-mobitram-st14-wagen-0777-am.html
- Stadler manufacturer data and diagram: https://www.stadlerrail.com/api/docs/x/ba1c9b54af/ti_heag0324de_print.pdf
- ST15 floor-height comparison: https://www.heagmobilo.de/wp-content/uploads/2025/05/250527_ST15_VA-Gutachten_Prasentation_final.pdf

Full factory CAD/engineering drawings were not available for ST12–ST14. The precise doors, windows, cabin equipment, roof equipment, upholstery, platform transitions and rear surfaces are reconstructed from photographs and published dimensions, not guaranteed factory geometry. ST15 section positions are scaled from the manufacturer's general arrangement, not a production CAD model. Interior seat positions are representative and not an exact as-built seat plan. No reference photograph or manufacturer's drawing is redistributed.
