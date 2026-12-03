/* Where the bottle and the words sit, arranged by hand in the bottle scroll page (Copy settings).
   Shared by the home page (words) and the bottle scene (camera).
   Bottle shots: x, y = the bottle's centre as a share of the screen; size = bottle height / screen height (over 1 crops top and bottom).
   Words: x, y = centre of the block as a share of the screen; size = type size in vw.
   wide = landscape screens, tall = portrait screens. */
window.GOLABII_BOTTLE_PLACEMENT = {
  "wide": {
    "start": {
      "x": -0.08,
      "y": 0.5,
      "size": 1.7
    },
    "end": {
      "x": 0.5,
      "y": 0.505,
      "size": 0.86
    },
    "head": {
      "x": 0.75,
      "y": 0.4,
      "size": 12.5
    },
    "left": {
      "x": 0.24,
      "y": 0.7,
      "size": 1.75
    },
    "right": {
      "x": 0.76,
      "y": 0.7,
      "size": 1.75
    },
    "facing": 20.0,
    "spin": 20.0
  },
  "tall": {
    "start": {
      "x": 0.0082,
      "y": 0.4424,
      "size": 0.9235
    },
    "end": {
      "x": 0.4881,
      "y": 0.4336,
      "size": 0.6295
    },
    "head": {
      "x": 0.701,
      "y": 0.276,
      "size": 17.0
    },
    "left": {
      "x": 0.27,
      "y": 0.86,
      "size": 3.4
    },
    "right": {
      "x": 0.73,
      "y": 0.86,
      "size": 3.4
    },
    "facing": -50.0,
    "spin": 14.0
  }
};
