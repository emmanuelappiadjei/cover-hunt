// Cover list. Each cover is played once.
// lat/lng = where the cover photo was taken (check it in Street View before filming).
// Or give an address instead: the game looks it up with Google (Geocoding API) the first time you open the cover.
// heading = which way the real-spot view faces on the results screen (0 = north, 90 = east).
window.COVERS = [
  {
    id: "pauls-boutique",
    title: "Paul's Boutique",
    artist: "Beastie Boys",
    year: 1989,
    clue: "A corner storefront at a four-way intersection in a downtown neighborhood.",
    address: "99 Rivington St, New York, NY 10002",
    heading: 45
  },
  {
    id: "abbey-road",
    title: "Abbey Road",
    artist: "The Beatles",
    year: 1969,
    clue: "A tree-lined road in a quiet London neighborhood, next to a famous recording studio. Look for the zebra crossing.",
    lat: 51.532056,
    lng: -0.177333,
    heading: 330
  },
  {
    id: "dressed-to-kill",
    title: "Dressed to Kill",
    artist: "KISS",
    year: 1975,
    clue: "A busy Manhattan street corner with a lamp post. The band stood out front in suits.",
    address: "W 23rd St & 8th Ave, New York, NY"
  },
  {
    id: "the-message",
    title: "The Message",
    artist: "Grandmaster Flash and the Furious Five",
    year: 1982,
    clue: "A Harlem street corner, a couple of blocks from the Apollo Theater.",
    address: "Frederick Douglass Blvd & W 123rd St, New York, NY"
  },
  {
    id: "vol-3",
    title: "Vol. 3... Life and Times of S. Carter",
    artist: "Jay-Z",
    year: 1999,
    clue: "Midtown Manhattan, a few blocks from Rockefeller Center.",
    address: "W 46th St & 6th Ave, New York, NY"
  },
  {
    id: "freewheelin",
    title: "The Freewheelin' Bob Dylan",
    artist: "Bob Dylan",
    year: 1963,
    clue: "A narrow, snowy Greenwich Village side street. A couple walking arm in arm.",
    address: "Jones St & W 4th St, New York, NY"
  },
  {
    id: "physical-graffiti",
    title: "Physical Graffiti",
    artist: "Led Zeppelin",
    year: 1975,
    clue: "An East Village tenement building with rows of fire escapes.",
    address: "96 St Marks Pl, New York, NY 10009"
  },
  {
    id: "lp-offline",
    title: "LP!",
    artist: "JPEGMAFIA",
    year: 2021,
    clue: "A liquor store storefront in the San Fernando Valley, Los Angeles.",
    address: "20043 Vanowen St, Winnetka, CA 91306"
  }
];
