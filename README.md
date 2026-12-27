# Breadboard Circuit

A small browser game about electricity. Build ten circuits on a breadboard, one simple physics idea at a time.

**Play:** https://wizzard262.github.io/breadboard-circuit/

- Seven parts: wire, LED, resistor, switch, battery, diode, capacitor
- Works on computers and phones
- Pick a part, then tap two holes (or drag a wire from hole to hole)
- The current is worked out for real, so any circuit that works counts, not just the expected one

| Level | Idea |
|---|---|
| 1. Close the loop | Current needs a complete loop |
| 2. Too much push | A resistor limits the current |
| 3. Pick a resistor | Ohm's law |
| 4. Flip the switch | A switch breaks the loop |
| 5. In a line | Series: the same current everywhere |
| 6. Side by side | Parallel: the full volts for each |
| 7. Stack the batteries | Batteries in series add up |
| 8. One way only | A diode lets current through one way |
| 9. Fade away | A capacitor stores electricity |
| 10. Master switch | All of it together |

Plain JavaScript with no libraries, made with Claude Code. Open `index.html` to run it. Tests: `node tests/rules.test.js`.
