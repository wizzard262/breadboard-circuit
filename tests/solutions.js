// A right answer for each level: [type, first leg, second leg, value]. Used by the rule tests and the browser check.
module.exports = [
  [["wire", "+4", "a4"], ["led", "c4", "c7"], ["wire", "e7", "-7"]],
  [["wire", "+2", "a2"], ["resistor", "c2", "c5", 330], ["led", "d5", "d8"], ["wire", "e8", "-8"]],
  [["wire", "+2", "a2"], ["resistor", "c2", "c5", 680], ["led", "d5", "d8"], ["wire", "e8", "-8"]],
  [["wire", "+2", "a2"], ["switch", "b2", "b5"], ["resistor", "c5", "c8", 330], ["led", "d8", "d11"], ["wire", "e11", "-11"]],
  [["wire", "+2", "a2"], ["resistor", "b2", "b5", 330], ["led", "c5", "c8"], ["led", "d8", "d11"], ["wire", "e11", "-11"]],
  [["wire", "+3", "a3"], ["wire", "+8", "a8"], ["led", "c3", "c6"], ["led", "c8", "c11"], ["wire", "e6", "-6"], ["wire", "e11", "-11"]],
  [["wire", "+3", "a3"], ["battery", "b6", "b3", 3], ["wire", "e10", "-10"]],
  [
    ["wire", "+1", "a1"], ["switch", "b1", "b4"], ["led", "c4", "c7"], ["wire", "e7", "-7"], ["diode", "d4", "d9"],
    ["wire", "+12", "a12"], ["switch", "b9", "b12"], ["led", "c9", "c11"], ["wire", "e11", "-11"]
  ],
  [
    ["wire", "+2", "a2"], ["switch", "b2", "b5"], ["resistor", "c5", "c8", 330], ["led", "d8", "d11"], ["wire", "e11", "-11"],
    ["capacitor", "a5", "a11", 4700]
  ],
  [
    ["wire", "+1", "a1"], ["switch", "b1", "b4"], ["switch", "c4", "c7"], ["resistor", "b7", "b10", 470],
    ["led", "d10", "d12"], ["wire", "e12", "-12"],
    ["wire", "e4", "f4"], ["resistor", "h4", "h7", 470], ["led", "g7", "g10"], ["wire", "j10", "-10"]
  ]
];
