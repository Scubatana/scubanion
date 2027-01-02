<?php

return [

	'teleport_speed_kmh' => (int) env('TELEPORT_SPEED_KMH', 1000),

	'teleport_min_distance_m' => (int) env('TELEPORT_MIN_DISTANCE_M', 5000),

	'max_accuracy_m' => (int) env('POSITION_MAX_ACCURACY_M', 1000),

	'ban_hours' => (int) env('QUEST_BAN_HOURS', 24),

];
