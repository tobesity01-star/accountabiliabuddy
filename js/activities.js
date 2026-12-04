// Every kind of thing you can log. Add running, gym sessions etc. here later;
// the database already stores any `type` with a numeric `amount`.
export const ACTIVITIES = {
  pullups: {
    label: 'Pull-ups',
    unit: 'reps',
    dailyGoal: 50,
    quickAdds: [1, 5, 10],
  },
};

export const DEFAULT_ACTIVITY = 'pullups';

// Marker colours, handed out in the order people joined.
export const MARKERS = ['blue', 'red', 'green', 'purple'];
