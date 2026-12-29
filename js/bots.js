export const STARTER = `# Your rulebook. The first true "when" wins.
when adjacent and energy >= 2 do strike
when aligned and energy >= 3 do shoot
when energy < 2 do rest
otherwise do advance
`;

export const HOUSE = [
  { name: 'Brawler', blurb: 'Runs in and swings.', code: `when adjacent and enemy_charged and dodge_ready and energy >= 3 do dodge
when adjacent and energy >= 2 do strike
when energy < 2 do rest
otherwise do advance` },
  { name: 'Sniper', blurb: 'Keeps its distance and shoots.', code: `when distance <= 2 and energy >= 3 and dodge_ready do dodge
when distance <= 2 do retreat
when aligned and energy >= 3 do shoot
when energy < 3 do rest
otherwise do align` },
  { name: 'Turtle', blurb: 'Guards, then punishes.', code: `when adjacent and enemy_last = strike and energy >= 1 do guard
when adjacent and energy >= 2 do strike
when aligned and energy >= 6 do shoot
when energy < 6 do rest
otherwise do advance` },
  { name: 'Ambusher', blurb: 'Hides, charges, strikes.', code: `when adjacent and energy >= 2 do strike
when not charged and distance > 2 and energy >= 6 do charge
when charged and aligned and energy >= 3 do shoot
when health < enemy_health and energy < 4 do cover
when charged do advance
when energy < 6 do rest
otherwise do advance` },
  { name: 'Champion', blurb: 'Counts your moves and adapts.', code: `when enemy_last = strike or enemy_last = shoot set attacks = attacks + 1
when adjacent and enemy_charged and dodge_ready and energy >= 3 do dodge
when adjacent and enemy_last = strike and random() < 0.35 do guard
when adjacent and energy >= 2 do strike
when aligned and not charged and energy >= 3 do shoot
when aligned and charged and energy >= 3 do shoot
when health > enemy_health + 20 and attacks > 6 and distance < 3 do retreat
when distance > 4 and energy >= 7 and not charged do charge
when energy < 3 do rest
otherwise do align` },
];
