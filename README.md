# StandOff

Write a fighting robot in a tiny rule language, then watch it battle and see why it did each thing.

```
when adjacent and energy >= 2 do strike
when aligned and energy >= 3 do shoot
otherwise do advance
```

## What is inside
| File | What it does |
|---|---|
| `js/lang.js` | Lexer, Pratt parser and compiler for the rule language, with errors by line |
| `js/engine.js` | Turn-based simulation, breadth-first pathfinding, seeded and repeatable |
| `js/tournament.js` | Two-sided tournaments and a hill-climbing auto-tuner |
| `js/app.js` | Editor, replay, rule-by-rule explanation, share links |

## Run and test
```sh
npm test
npm start     # then open http://localhost:8000
```
No dependencies and no build step.

