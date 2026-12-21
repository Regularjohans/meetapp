// Activity dates/times use the device's local calendar, like the posting form.
export function activityStart(activity) {
  const value = new Date(`${activity.activity_date}T${activity.start_time || '00:00:00'}`).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function activityEnd(activity) {
  const value = new Date(`${activity.activity_date}T${activity.end_time || '23:59:59'}`).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function isCurrentActivity(activity, now = Date.now()) {
  return ['open', 'active'].includes(activity.status) && activityEnd(activity) > Number(now);
}

export function isPublicListing(activity, now = Date.now()) {
  if (!['open', 'active'].includes(activity.status)) return false;
  const cutoff = activity.start_time ? activityStart(activity) : activityEnd(activity);
  return cutoff > Number(now);
}

export function partitionMeetups(activities, now = Date.now()) {
  const mine = activities.filter(activity => activity.my_participation);
  const isUpcoming = activity => isCurrentActivity(activity, now) &&
    !['left', 'walked_away'].includes(activity.my_participation.status);
  return {
    upcoming: mine.filter(isUpcoming).sort((a, b) => activityStart(a) - activityStart(b)),
    history: mine.filter(activity => !isUpcoming(activity)).sort((a, b) => activityStart(b) - activityStart(a)),
  };
}
