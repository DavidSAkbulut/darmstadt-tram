// Merkez: raw/area.json. Eberstadt koridoru aynı sorguyla, yalnız bbox değiştirilerek üç parçada alınır:
// raw/area_s1.json 49.8060,8.6385,49.8260,8.6525 | raw/area_s2.json 49.8260,8.6385,49.8480,8.6525 | raw/area_s3.json 49.8480,8.6385,49.8685,8.6525
// Lichtenbergschule kolu: raw/area_e1.json 49.8485,8.6480,49.8590,8.6600 | raw/area_e2.json 49.8590,8.6480,49.8690,8.6605 | raw/area_e3.json 49.8670,8.6565,49.8720,8.6640
[out:json][timeout:150][bbox:49.8675,8.6235,49.8785,8.6580];
(way[railway];node[railway];node[public_transport];way[building];relation[building];way["building:part"];way[highway];way[landuse];way[leisure];way[natural];relation[leisure];node[natural=tree];way[barrier];node[highway~"traffic_signals|crossing|street_lamp"];node[historic];way[historic];way[man_made];way[amenity=parking];);
out body geom;
