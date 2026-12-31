<?php

return [

	'reward_xp' => (int) env('ENCOUNTER_REWARD_XP', 50),

	'daily_rewards' => (int) env('ENCOUNTER_DAILY_REWARDS', 5),

	'max_distance_m' => (int) env('ENCOUNTER_MAX_DISTANCE_M', 100),

	'max_accuracy_m' => (int) env('ENCOUNTER_MAX_ACCURACY_M', 50),

	'position_max_age_minutes' => (int) env('ENCOUNTER_POSITION_MAX_AGE_MINUTES', 10),

	'borne_window_minutes' => (int) env('ENCOUNTER_BORNE_WINDOW_MINUTES', 10),

	'zone_precision' => (int) env('ENCOUNTER_ZONE_PRECISION', 6),

	'zone_retention_days' => (int) env('ENCOUNTER_ZONE_RETENTION_DAYS', 30),

];
