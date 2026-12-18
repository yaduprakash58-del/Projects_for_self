import React, { useState, useEffect } from 'react';
import {
  Box, Grid, Card, CardContent, Typography, Chip, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Button, CircularProgress,
  Avatar
} from '@mui/material';
import {
  ReceiptLong, CheckCircle, HourglassEmpty, Edit, TrendingUp, Add
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { billAPI } from '../../api/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { format } from 'date-fns';
import {
  brand, enter, stagger, shimmer, sweep, useCountUp, iconSettle, pulseHalo, Marquee, DrawnUnderline,
} from '../../utils/motion.jsx';

// Stat card: counts its number up, enters in sequence, lifts and spins its icon on hover.
const StatCard = ({ title, value, format: formatValue = (v) => Math.round(v), icon, color, subtitle, delay }) => {
  const animated = useCountUp(value);
  // Size by the final value, so the font does not jump while the number counts up.
  const text = formatValue(animated);
  const finalLength = String(formatValue(value)).length;
  return (
    <Card sx={{
      height: '100%', position: 'relative', overflow: 'hidden', ...enter(delay),
      '&:hover': { transform: 'translateY(-4px)', boxShadow: `0 14px 30px ${color}33` },
      '&:hover .stat-icon': { transform: 'rotate(-8deg) scale(1.1)' },
      // Top bar: a fixed gradient, with a light streak sliding across it (transform only).
      '&::before': {
        content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: 4,
        background: `linear-gradient(90deg, ${color}, ${brand.gold}, ${color})`,
      },
      '&::after': {
        content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: 4, pointerEvents: 'none',
        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)',
        animation: `${sweep} 3.5s ease-in-out ${delay + 600}ms infinite`,
        willChange: 'transform',
      },
    }}>
      <CardContent sx={{ p: 3 }}>
        {/* Title + icon on top; the number gets its own full-width line, so even large amounts
            (e.g. ₹12,60,400.50) fit. Only long values use a smaller font; short counts stay big. */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={500} sx={{ pt: 0.5 }}>{title}</Typography>
          <Box className="stat-icon" sx={{
            position: 'relative',
            flexShrink: 0,
            isolation: 'isolate', // keeps the z-index:-1 halo inside this box, above its background
            width: 52, height: 52, borderRadius: 2.5,
            background: `linear-gradient(135deg, ${color}22, ${color}44)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: `1px solid ${color}33`,
            transition: 'transform 0.35s cubic-bezier(.2,.8,.2,1)',
            // Breathing halo behind the icon (opacity/scale only).
            '&::before': {
              content: '""', position: 'absolute', inset: -6, borderRadius: 3.5, zIndex: -1,
              background: `radial-gradient(circle, ${color}40 0%, transparent 70%)`,
              animation: `${pulseHalo} 3.2s ease-in-out ${delay / 1000 + 1}s infinite`,
            },
          }}>
            {/* The pop-in is on the icon, not the box, so the box's hover transform still works. */}
            {React.cloneElement(icon, {
              sx: { color, fontSize: 26, animation: `${iconSettle} 0.9s cubic-bezier(.2,.8,.2,1) ${delay + 200}ms both` },
            })}
          </Box>
        </Box>
        <Typography variant="h4" fontWeight={800} color="text.primary" sx={{
          mt: 0.5, lineHeight: 1.15, whiteSpace: 'nowrap',
          fontSize: finalLength > 12 ? '1.3rem' : finalLength > 9 ? '1.65rem' : undefined,
        }}>
          {text}
        </Typography>
        {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
      </CardContent>
    </Card>
  );
};

const formatRupees = (v) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const statusConfig = {
  DRAFT:     { color: 'default', label: 'Draft' },
  PENDING:   { color: 'warning', label: 'Pending' },
  PAID:      { color: 'success', label: 'Paid' },
  CANCELLED: { color: 'error',   label: 'Cancelled' },
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    billAPI.getDashboard().then(r => setStats(r.data)).finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
      <CircularProgress color="primary" />
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 2, md: 4 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4, ...enter(0) }}>
        <Box>
          <Typography variant="h4" fontWeight={800}>
            {getGreeting()},{' '}
            <DrawnUnderline delayMs={700} thickness={3}>
            <Box component="span" sx={{
              background: `linear-gradient(90deg, ${brand.main}, ${brand.gold}, ${brand.main})`,
              backgroundSize: '200% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
              // Two passes, then it rests (it is on screen the whole time).
              animation: `${shimmer} 3s linear 2`,
            }}>
              {user?.username}
            </Box>
            </DrawnUnderline>{' '}👋
          </Typography>
          <Typography variant="body1" color="text.secondary" mt={0.5}>
            Here's what's happening with your invoices today
          </Typography>
        </Box>
        {isAdmin && (
          <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/bills/create')}
            sx={{ display: { xs: 'none', sm: 'flex' } }}>
            New Invoice
          </Button>
        )}
      </Box>

      {/* Ticker of recent invoices: scrolls endlessly, pauses on hover, click to open */}
      {stats?.recentBills?.length > 0 && (
        <Box sx={{ mb: 3, ...enter(60) }}>
          <Marquee
            items={stats.recentBills}
            secondsPerItem={5}
            renderItem={(bill) => {
              const sc = statusConfig[bill.status] || statusConfig.DRAFT;
              const dot = { success: '#2e7d32', warning: '#d9822b', error: '#c62828', default: '#9e8a8d' }[sc.color];
              return (
                <Box
                  role="link" tabIndex={-1}
                  onClick={() => navigate(`/bills/${bill.id}`)}
                  sx={{
                    display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderRadius: 99, cursor: 'pointer',
                    background: '#fff', border: '1px solid rgba(139,30,46,0.12)', whiteSpace: 'nowrap',
                    boxShadow: '0 2px 8px rgba(46,8,16,0.05)',
                    transition: 'transform 0.2s, border-color 0.2s',
                    '&:hover': { transform: 'translateY(-2px)', borderColor: brand.gold },
                  }}
                >
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', background: dot }} />
                  <Typography variant="body2" fontWeight={700} color="primary">{bill.billNumber}</Typography>
                  <Typography variant="body2" color="text.secondary">{bill.customerName}</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    ₹{Number(bill.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </Typography>
                  <Typography variant="caption" sx={{ color: dot, fontWeight: 700 }}>{sc.label}</Typography>
                </Box>
              );
            }}
          />
        </Box>
      )}

      {/* Stats */}
      <Grid container spacing={3} mb={4}>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard title="Total Bills" value={stats?.totalBills ?? 0} delay={80}
            icon={<ReceiptLong />} color={brand.main} />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard title="Paid" value={stats?.paidBills ?? 0} delay={160}
            icon={<CheckCircle />} color="#2e7d32" />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard title="Pending" value={stats?.pendingBills ?? 0} delay={240}
            icon={<HourglassEmpty />} color="#d9822b" />
        </Grid>
        <Grid item xs={12} sm={6} lg={3}>
          <StatCard
            title="Total Revenue"
            value={Number(stats?.totalRevenue ?? 0)} format={formatRupees} delay={320}
            icon={<TrendingUp />} color="#B8862F"
            subtitle="From paid invoices"
          />
        </Grid>
      </Grid>

      {/* Recent Bills */}
      <Card sx={enter(400)}>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6" fontWeight={700}>Recent Invoices</Typography>
            <Button size="small" onClick={() => navigate('/bills')} sx={{ fontWeight: 600 }}>
              View All
            </Button>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Bill #</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Amount</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {stats?.recentBills?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No bills yet. Create your first invoice!
                    </TableCell>
                  </TableRow>
                ) : (
                  stats?.recentBills?.map((bill, i) => {
                    const sc = statusConfig[bill.status] || statusConfig.DRAFT;
                    return (
                      <TableRow key={bill.id} hover sx={{ cursor: 'pointer', ...enter(480 + stagger(i, 60)) }}
                        onClick={() => navigate(`/bills/${bill.id}`)}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={700} color="primary">
                            {bill.billNumber}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Avatar sx={{ width: 30, height: 30, fontSize: 12 }}>
                              {bill.customerName?.charAt(0)}
                            </Avatar>
                            <Typography variant="body2">{bill.customerName}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">
                            {bill.billDate ? format(new Date(bill.billDate), 'MMM dd, yyyy') : '-'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>
                            ₹{Number(bill.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip label={sc.label} color={sc.color} size="small" />
                        </TableCell>
                        <TableCell align="right">
                          {isAdmin && (
                            <Button size="small" startIcon={<Edit />}
                              onClick={(e) => { e.stopPropagation(); navigate(`/bills/${bill.id}/edit`); }}>
                              Edit
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
}
