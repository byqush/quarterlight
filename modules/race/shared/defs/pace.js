// What a medal takes in every bend: ms for the whole race, in the order of phrasesOf(track) in ../places.js, all of them together the time of the medal. For whoever has no best run yet.
// From test/pilot.js: bronze is its first evening (skill 0), silver a good one (0.5), gold somebody who drifts (0.8), each stretched to the medal. places.test.js says what belongs here
// when the road or a medal has changed.
export const PACE = {
  mile: {
    gold: [2431, 1770, 5746, 6121, 3698, 1984, 2983, 6657, 4836, 4804, 5228, 5744],
    silver: [2549, 2162, 7426, 6305, 4462, 2049, 3655, 7662, 5788, 5955, 6000, 6985],
    bronze: [3156, 3228, 10385, 7681, 5846, 2321, 4838, 8845, 7844, 8239, 7734, 7882],
  },
  change: {
    gold: [3909, 9904, 17591, 6313, 13387, 17896],
    silver: [4027, 12434, 19442, 7429, 16626, 20041],
    bronze: [4290, 17086, 22573, 9796, 18842, 22413],
  },
};
