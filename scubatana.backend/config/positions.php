<?php

return [

	'teleport_speed_kmh' => (int) env('TELEPORT_SPEED_KMH', 1000),

	'teleport_min_distance_m' => (int) env('TELEPORT_MIN_DISTANCE_M', 5000),

	'teleport_accuracy_cap_m' => (int) env('TELEPORT_ACCURACY_CAP_M', 10000),

	'ban_hours' => (int) env('QUEST_BAN_HOURS', 24),

];
