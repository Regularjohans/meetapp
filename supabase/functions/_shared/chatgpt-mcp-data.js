import { matchesPublicActivity } from './chatgpt-mcp.js';

// Read existing public tables only. Never query profiles or participants.
export const PUBLIC_ACTIVITY_COLUMNS = 'id,title,description,category,categories,city,meeting_spot,activity_date,start_time,end_time,max_people,status';
export const PAGE_SIZE = 100;
export const MAX_SCAN_ROWS = 2000;

export function createPublicActivityReader(supabase) {
  return async criteria => {
    const matches = [];
    for (let offset = 0; offset < MAX_SCAN_ROWS; offset += PAGE_SIZE) {
      const minDate = criteria.dateFrom && criteria.dateFrom > criteria.todayISO ? criteria.dateFrom : criteria.todayISO;
      let query = supabase.from('activities').select(PUBLIC_ACTIVITY_COLUMNS)
        .in('status', ['open', 'active']).gte('activity_date', minDate)
        .order('activity_date').order('start_time').order('id')
        .range(offset, offset + PAGE_SIZE - 1);
      if (criteria.date) query = query.eq('activity_date', criteria.date);
      else if (criteria.dateTo) query = query.lte('activity_date', criteria.dateTo);
      const { data: rows, error } = await query;
      if (error || !Array.isArray(rows)) throw new Error('Public activity query failed');
      const candidates = rows.filter(row => matchesPublicActivity(row, criteria));
      if (candidates.length) {
        const { data: counts, error: countError } = await supabase.from('activity_participant_counts')
          .select('activity_id,participant_count').in('activity_id', candidates.map(row => row.id));
        if (countError || !Array.isArray(counts)) throw new Error('Public count query failed');
        const countMap = new Map(counts.map(row => [row.activity_id, row.participant_count]));
        for (const row of candidates) {
          const count = countMap.get(row.id);
          const known = Number.isInteger(count) && count >= 0;
          if (known && count >= row.max_people) continue;
          matches.push({ ...row, participant_count: known ? count : null });
          if (matches.length >= criteria.limit) return { rows: matches, truncated: false };
        }
      }
      if (rows.length < PAGE_SIZE) return { rows: matches, truncated: false };
    }
    return { rows: matches, truncated: true };
  };
}
