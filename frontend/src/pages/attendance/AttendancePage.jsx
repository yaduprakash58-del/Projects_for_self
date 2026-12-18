import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Card, CardContent, Typography, IconButton, Button, Grid, MenuItem, TextField,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, Tooltip, CircularProgress,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer, ButtonBase,
} from '@mui/material';
import {
  ChevronLeft, ChevronRight, EventAvailable, AccessTime, CalendarMonth, StickyNote2, Today,
} from '@mui/icons-material';
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, isWeekend,
  parseISO, startOfMonth, startOfWeek, subMonths,
} from 'date-fns';
import { toast } from 'react-toastify';
import { attendanceAPI, userAPI, errorMessage } from '../../api/index.jsx';
import { brand, enter, RevealCard, useCountUp } from '../../utils/motion.jsx';

const ISO_DATE = 'yyyy-MM-dd';
const ISO_MONTH = 'yyyy-MM';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const QUICK_HOURS = [4, 6, 8, 9];

// Sequential maroon scale for day cells (more hours = darker). Every shaded cell also shows its
// hours as text, so colour is never the only signal. Text colours meet 4.5:1 on each step.
const HOUR_STEPS = [
  { min: 10, bg: brand.dark, text: '#fff' },
  { min: 8, bg: brand.light, text: '#fff' },
  { min: 4, bg: '#E5A3AE', text: '#2A1215' },
  { min: 0, bg: '#F4D6DB', text: '#2A1215' },
];
const stepFor = (hours) => HOUR_STEPS.find((s) => hours >= s.min);

/** 8 -> "8", 7.5 -> "7.5", 7.25 -> "7.25" */
const fmtHours = (h) => Number(h).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const monthLabel = (ym) => format(parseISO(`${ym}-01`), 'MMMM yyyy');

const StatTile = ({ label, value, suffix, icon, delay }) => {
  const animated = useCountUp(value);
  return (
    <Card sx={{ height: '100%', ...enter(delay) }}>
      <CardContent sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{
          width: 44, height: 44, borderRadius: 2, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `linear-gradient(135deg, ${brand.main}1f, ${brand.main}3d)`, color: brand.main,
        }}>
          {icon}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h5" fontWeight={700} color="text.primary">
            {fmtHours(Math.round(animated * 100) / 100)}{suffix}
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};

export default function AttendancePage() {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState(() => localStorage.getItem('attendance.userId') || '');
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [days, setDays] = useState({});            // 'yyyy-MM-dd' -> { hours, note }
  const [loadingDays, setLoadingDays] = useState(false);
  const [editing, setEditing] = useState(null);    // { date, hours, note, existing }
  const [saving, setSaving] = useState(false);
  const [range, setRange] = useState(() => ({
    from: format(subMonths(new Date(), 2), ISO_MONTH),
    to: format(new Date(), ISO_MONTH),
  }));
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Users for the dropdown; keep the last chosen user if still present.
  useEffect(() => {
    userAPI.getAll()
      .then((res) => {
        const list = res.data || [];
        setUsers(list);
        setUserId((current) =>
          list.some((u) => String(u.id) === String(current)) ? String(current) : (list[0] ? String(list[0].id) : ''));
      })
      .catch((err) => toast.error(errorMessage(err, 'Failed to load users')));
  }, []);

  useEffect(() => { if (userId) localStorage.setItem('attendance.userId', userId); }, [userId]);

  const loadDays = useCallback(() => {
    if (!userId) return;
    setLoadingDays(true);
    attendanceAPI.days(userId, format(startOfMonth(month), ISO_DATE), format(endOfMonth(month), ISO_DATE))
      .then((res) => {
        const map = {};
        (res.data || []).forEach((d) => { map[d.date] = { hours: Number(d.hours), note: d.note || '' }; });
        setDays(map);
      })
      .catch((err) => toast.error(errorMessage(err, 'Failed to load attendance')))
      .finally(() => setLoadingDays(false));
  }, [userId, month]);

  const loadSummary = useCallback(() => {
    if (!userId || !range.from || !range.to) return;
    if (range.to < range.from) { setSummary(null); return; }
    setLoadingSummary(true);
    attendanceAPI.summary(userId, range.from, range.to)
      .then((res) => setSummary(res.data))
      .catch((err) => toast.error(errorMessage(err, 'Failed to load monthly totals')))
      .finally(() => setLoadingSummary(false));
  }, [userId, range]);

  useEffect(() => { loadDays(); }, [loadDays]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  // Calendar grid: whole weeks (Mon-Sun) covering the month.
  const gridDays = useMemo(() => eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  }), [month]);

  const monthTotals = useMemo(() => {
    const values = Object.values(days);
    const total = values.reduce((sum, d) => sum + d.hours, 0);
    return { total, count: values.length, avg: values.length ? total / values.length : 0 };
  }, [days]);

  const openDay = (date) => {
    const key = format(date, ISO_DATE);
    const existing = days[key];
    setEditing({ date, hours: existing ? String(existing.hours) : '', note: existing?.note || '', existing: Boolean(existing) });
  };

  const hoursError = (value) => {
    if (value === '' || value == null) return 'Enter the hours worked';
    const n = Number(value);
    if (Number.isNaN(n) || n < 0.25 || n > 24) return 'Between 0.25 and 24';
    // Tolerance: in floating point 0.29 * 100 is 28.999..., not 29.
    if (Math.abs(Math.round(n * 100) - n * 100) > 1e-9) return 'At most 2 decimal places';
    return '';
  };

  const saveDay = async () => {
    if (!editing || hoursError(editing.hours)) return;
    setSaving(true);
    try {
      await attendanceAPI.save(userId, format(editing.date, ISO_DATE), {
        hours: Number(editing.hours), note: editing.note.trim() || null,
      });
      toast.success(`Saved ${fmtHours(editing.hours)}h for ${format(editing.date, 'd MMM')}`);
      setEditing(null);
      loadDays();
      loadSummary();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'));
    } finally {
      setSaving(false);
    }
  };

  const clearDay = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await attendanceAPI.clear(userId, format(editing.date, ISO_DATE));
      toast.success(`Cleared ${format(editing.date, 'd MMM')}`);
      setEditing(null);
      loadDays();
      loadSummary();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to clear'));
    } finally {
      setSaving(false);
    }
  };

  const selectedUser = users.find((u) => String(u.id) === String(userId));
  const maxMonthHours = Math.max(1, ...(summary?.months || []).map((m) => Number(m.totalHours)));
  const editError = editing ? hoursError(editing.hours) : '';

  return (
    <Box sx={{ p: { xs: 2, md: 4 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'space-between', alignItems: 'center', mb: 3, ...enter(0) }}>
        <Box>
          <Typography variant="h4" fontWeight={800}>Attendance</Typography>
          <Typography color="text.secondary" mt={0.5}>Record daily hours and see monthly totals</Typography>
        </Box>
        <TextField
          select size="small" label="User" value={userId} sx={{ minWidth: 220 }}
          onChange={(e) => setUserId(e.target.value)}
          disabled={!users.length}
        >
          {users.map((u) => (
            <MenuItem key={u.id} value={String(u.id)}>{u.username} · {u.role}</MenuItem>
          ))}
        </TextField>
      </Box>

      {!userId ? (
        <Card><CardContent sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
          No users yet. Create one on the Manage Users page first.
        </CardContent></Card>
      ) : (
        <>
          {/* Month KPIs */}
          <Grid container spacing={2} mb={3}>
            <Grid item xs={12} sm={4}>
              <StatTile label={`Total hours · ${format(month, 'MMM yyyy')}`} value={monthTotals.total} suffix="h"
                icon={<AccessTime />} delay={60} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <StatTile label="Days worked" value={monthTotals.count} suffix="" icon={<EventAvailable />} delay={120} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <StatTile label="Average per day worked" value={monthTotals.avg} suffix="h" icon={<CalendarMonth />} delay={180} />
            </Grid>
          </Grid>

          {/* Calendar */}
          <RevealCard delay={120} sx={{ mb: 3 }}>
            <CardContent sx={{ p: { xs: 2, md: 3 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                <IconButton aria-label="Previous month" onClick={() => setMonth((m) => subMonths(m, 1))}><ChevronLeft /></IconButton>
                <Typography variant="h6" fontWeight={700} sx={{ minWidth: 170, textAlign: 'center' }}>
                  {format(month, 'MMMM yyyy')}
                </Typography>
                <IconButton aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}><ChevronRight /></IconButton>
                <Button size="small" startIcon={<Today />} onClick={() => setMonth(startOfMonth(new Date()))}>This month</Button>
                <Box sx={{ flex: 1 }} />
                {loadingDays && <CircularProgress size={20} />}
                <Typography variant="body2" color="text.secondary">
                  {selectedUser ? `${selectedUser.username} · click a day to enter hours` : ''}
                </Typography>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: { xs: 0.5, md: 1 } }}>
                {WEEKDAYS.map((d) => (
                  <Typography key={d} variant="caption" sx={{ textAlign: 'center', fontWeight: 700, color: 'text.secondary', pb: 0.5 }}>
                    {d}
                  </Typography>
                ))}
                {gridDays.map((date, i) => {
                  const key = format(date, ISO_DATE);
                  const inMonth = isSameMonth(date, month);
                  const entry = inMonth ? days[key] : undefined;
                  const step = entry ? stepFor(entry.hours) : null;
                  return (
                    <ButtonBase
                      key={key}
                      disabled={!inMonth}
                      onClick={() => openDay(date)}
                      aria-label={`${format(date, 'EEEE d MMMM')}${entry ? `, ${fmtHours(entry.hours)} hours` : ', no hours'}`}
                      sx={{
                        minHeight: { xs: 56, md: 84 }, borderRadius: 2, p: { xs: 0.5, md: 1 },
                        display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between',
                        textAlign: 'left',
                        visibility: inMonth ? 'visible' : 'hidden',
                        background: step ? step.bg : (isWeekend(date) ? '#F7F1F2' : '#FCFAFA'),
                        color: step ? step.text : 'text.primary',
                        border: isToday(date) ? `2px solid ${brand.gold}` : '1px solid rgba(92,15,27,0.08)',
                        transition: 'transform 0.2s, box-shadow 0.2s',
                        animation: `${enter(Math.min(i * 12, 400)).animation}`,
                        '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 8px 18px rgba(46,8,16,0.12)' },
                        '&.Mui-focusVisible': { outline: `2px solid ${brand.main}`, outlineOffset: 2 },
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="caption" fontWeight={700} sx={{ opacity: step ? 0.9 : 0.7 }}>
                          {format(date, 'd')}
                        </Typography>
                        {entry?.note && (
                          <Tooltip title={entry.note}>
                            <StickyNote2 sx={{ fontSize: 14, opacity: 0.85 }} />
                          </Tooltip>
                        )}
                      </Box>
                      {entry && (
                        <Typography sx={{ fontWeight: 800, fontSize: { xs: 13, md: 18 }, textAlign: 'center', lineHeight: 1.1 }}>
                          {fmtHours(entry.hours)}h
                        </Typography>
                      )}
                    </ButtonBase>
                  );
                })}
              </Box>

              {/* Legend for the shading */}
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2, alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary">Shading:</Typography>
                {[...HOUR_STEPS].reverse().map((s, i, arr) => (
                  <Box key={s.min} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ width: 14, height: 14, borderRadius: '3px', background: s.bg }} />
                    <Typography variant="caption" color="text.secondary">
                      {arr[i + 1] ? (s.min === 0 ? `under ${arr[i + 1].min}h` : `${s.min}–${arr[i + 1].min}h`) : `${s.min}h+`}
                    </Typography>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <Box sx={{ width: 14, height: 14, borderRadius: '3px', border: `2px solid ${brand.gold}` }} />
                  <Typography variant="caption" color="text.secondary">today</Typography>
                </Box>
              </Box>
            </CardContent>
          </RevealCard>

          {/* Monthly totals over a range */}
          <RevealCard delay={180}>
            <CardContent sx={{ p: { xs: 2, md: 3 } }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" fontWeight={700} sx={{ flex: 1, minWidth: 200 }}>Monthly totals</Typography>
                <TextField type="month" size="small" label="From" InputLabelProps={{ shrink: true }}
                  value={range.from} inputProps={{ max: range.to }}
                  onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
                <TextField type="month" size="small" label="To" InputLabelProps={{ shrink: true }}
                  value={range.to} inputProps={{ min: range.from }}
                  onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
                {loadingSummary && <CircularProgress size={20} />}
              </Box>

              {range.to < range.from ? (
                <Typography color="error">"To" must not be before "From".</Typography>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Month</TableCell>
                        <TableCell align="right">Days worked</TableCell>
                        <TableCell align="right">Total hours</TableCell>
                        <TableCell sx={{ width: { xs: 90, md: '35%' } }} />
                        <TableCell align="right">Avg / day</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(summary?.months || []).map((m, i) => {
                        const hours = Number(m.totalHours);
                        return (
                          <TableRow key={m.month} hover sx={enter(i * 50)}>
                            <TableCell>
                              <Button size="small" sx={{ p: 0, minWidth: 0, fontWeight: 600 }}
                                onClick={() => setMonth(startOfMonth(parseISO(`${m.month}-01`)))}>
                                {monthLabel(m.month)}
                              </Button>
                            </TableCell>
                            <TableCell align="right">{m.daysWorked}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{fmtHours(hours)}h</TableCell>
                            <TableCell>
                              {/* Thin bar: square at the baseline, 4px rounded data-end; tooltip on hover. */}
                              <Tooltip title={`${monthLabel(m.month)}: ${fmtHours(hours)}h over ${m.daysWorked} day${m.daysWorked === 1 ? '' : 's'}`}>
                                <Box sx={{ py: 1, cursor: 'default' }}>
                                  <Box sx={{
                                    height: 10, borderRadius: '0 4px 4px 0', background: brand.main,
                                    width: `${(hours / maxMonthHours) * 100}%`, minWidth: hours > 0 ? 3 : 0,
                                    transformOrigin: 'left', animation: `${enter(150 + i * 60).animation}`,
                                  }} />
                                </Box>
                              </Tooltip>
                            </TableCell>
                            <TableCell align="right">{fmtHours(m.averageHours)}h</TableCell>
                          </TableRow>
                        );
                      })}
                      {summary && (
                        <TableRow>
                          <TableCell sx={{ fontWeight: 800 }}>Total</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>{summary.totalDays}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>{fmtHours(summary.totalHours)}h</TableCell>
                          <TableCell />
                          <TableCell align="right" sx={{ fontWeight: 800 }}>{fmtHours(summary.averageHours)}h</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </RevealCard>
        </>
      )}

      {/* Enter hours for one day */}
      <Dialog open={Boolean(editing)} onClose={() => !saving && setEditing(null)} fullWidth maxWidth="xs">
        {editing && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              {format(editing.date, 'EEEE, d MMMM yyyy')}
              <Typography variant="body2" color="text.secondary">{selectedUser?.username}</Typography>
            </DialogTitle>
            <DialogContent>
              <Box component="form" id="attendance-form" onSubmit={(e) => { e.preventDefault(); saveDay(); }} sx={{ pt: 1 }}>
                <TextField
                  autoFocus fullWidth type="number" label="Hours worked" value={editing.hours}
                  onChange={(e) => setEditing((d) => ({ ...d, hours: e.target.value }))}
                  inputProps={{ min: 0.25, max: 24, step: 0.25 }}
                  error={editing.hours !== '' && Boolean(editError)}
                  helperText={editing.hours !== '' && editError ? editError : '0.25 to 24 hours'}
                />
                <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
                  {QUICK_HOURS.map((h) => (
                    <Chip key={h} label={`${h}h`} clickable
                      color={Number(editing.hours) === h ? 'primary' : 'default'}
                      onClick={() => setEditing((d) => ({ ...d, hours: String(h) }))} />
                  ))}
                </Box>
                <TextField
                  fullWidth label="Note (optional)" value={editing.note} sx={{ mt: 2 }}
                  inputProps={{ maxLength: 255 }}
                  onChange={(e) => setEditing((d) => ({ ...d, note: e.target.value }))}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              {editing.existing && (
                <Button color="error" onClick={clearDay} disabled={saving} sx={{ mr: 'auto' }}>Clear day</Button>
              )}
              <Button onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button type="submit" form="attendance-form" variant="contained" disabled={saving || Boolean(editError)}>
                {saving ? <CircularProgress size={18} color="inherit" /> : 'Save'}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
