<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/back/controllers/VideoTimeseriesController.php';

use Web\Controllers\VideoTimeseriesController;

$controller = (new ReflectionClass(VideoTimeseriesController::class))
    ->newInstanceWithoutConstructor();
$method = new ReflectionMethod(VideoTimeseriesController::class, 'sumPlatformsPerBucket');

$byPlatform = [
    'FACEBOOK' => [
        ['ts' => '2026-07-29 23:00:00.000', 'value' => 2900],
        ['ts' => '2026-07-30 00:00:00.000', 'value' => 0],
        ['ts' => '2026-07-30 01:00:00.000', 'value' => 3100],
    ],
    'YOUTUBE' => [
        ['ts' => '2026-07-30 00:00:00.000', 'value' => 172],
    ],
];

$floor = new ReflectionMethod(VideoTimeseriesController::class, 'enforceCumulativeFloor');
$actual = $method->invoke($controller, $floor->invoke($controller, $byPlatform));

$expected = [
    ['ts' => '2026-07-29 23:00:00.000', 'value' => 2900],
    ['ts' => '2026-07-30 00:00:00.000', 'value' => 3072],
    ['ts' => '2026-07-30 01:00:00.000', 'value' => 3272],
];

if ($actual !== $expected) {
    fwrite(STDERR, "Unexpected aggregation:\n" . var_export($actual, true) . "\n");
    exit(1);
}

echo "VideoTimeseriesAggregationTest OK\n";
