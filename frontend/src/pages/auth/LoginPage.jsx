import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Card, CardContent, TextField, Button, Typography,
  InputAdornment, IconButton, CircularProgress, Divider, Fade
} from '@mui/material';
import {
  Visibility, VisibilityOff, ReceiptLong, PersonOutline, LockOutlined,
  CheckCircle, Bolt, PictureAsPdf, WhatsApp, KeyboardCapslock
} from '@mui/icons-material';
import { keyframes } from '@emotion/react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { authAPI, errorMessage } from '../../api/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

// ---------- Animations ----------
const gradientShift = keyframes`
  0%   { background-position: 0% 50%; }
  50%  { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;
const drift = keyframes`
  0%   { transform: translate(0, 0) scale(1); }
  33%  { transform: translate(40px, -30px) scale(1.08); }
  66%  { transform: translate(-30px, 25px) scale(0.95); }
  100% { transform: translate(0, 0) scale(1); }
`;
const floatCard = keyframes`
  0%, 100% { transform: translateY(0) rotate(var(--rot)); }
  50%      { transform: translateY(-14px) rotate(var(--rot)); }
`;
const riseIn = keyframes`
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
`;
const glow = keyframes`
  0%, 100% { box-shadow: 0 8px 24px rgba(92,107,192,0.45); }
  50%      { box-shadow: 0 8px 36px rgba(124,77,255,0.75); }
`;
const shine = keyframes`
  from { left: -60%; }
  to   { left: 130%; }
`;
const shake = keyframes`
  10%, 90% { transform: translateX(-2px); }
  20%, 80% { transform: translateX(4px); }
  30%, 50%, 70% { transform: translateX(-8px); }
  40%, 60% { transform: translateX(8px); }
`;

// Turn every animation off for people who asked their OS for reduced motion.
const reducedMotion = {
  '@media (prefers-reduced-motion: reduce)': {
    animation: 'none !important',
    transition: 'none !important',
  },
};

// Entrance animation with a delay, for staggering items one after another.
const enter = (delayMs) => ({
  opacity: 0,
  animation: `${riseIn} 0.6s cubic-bezier(.2,.8,.2,1) ${delayMs}ms forwards`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 1 },
});

// ---------- Decorative pieces ----------
const Blob = ({ size, color, top, left, right, bottom, duration, delay = 0 }) => (
  <Box aria-hidden sx={{
    position: 'absolute', width: size, height: size, borderRadius: '50%',
    background: color, filter: 'blur(60px)', opacity: 0.55,
    top, left, right, bottom,
    animation: `${drift} ${duration}s ease-in-out ${delay}s infinite`,
    ...reducedMotion,
  }} />
);

// Sample invoice cards that float on the brand panel (illustrative only, not real data).
const SampleInvoice = ({ number, customer, amount, status, color, rot, top, left, delay }) => (
  <Box aria-hidden sx={{
    position: 'absolute', top, left, '--rot': rot,
    width: 210, p: 2, borderRadius: 3,
    background: 'rgba(255,255,255,0.10)',
    border: '1px solid rgba(255,255,255,0.18)',
    backdropFilter: 'blur(12px)',
    boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
    color: 'white',
    animation: `${floatCard} 6s ease-in-out ${delay}s infinite`,
    transform: `rotate(${rot})`,
    ...reducedMotion,
  }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
      <Typography variant="caption" sx={{ opacity: 0.8, fontWeight: 600 }}>{number}</Typography>
      <Box sx={{ px: 1, py: 0.25, borderRadius: 1, fontSize: 11, fontWeight: 700, background: color }}>{status}</Box>
    </Box>
    <Typography variant="body2" sx={{ opacity: 0.85 }}>{customer}</Typography>
    <Typography variant="h6" sx={{ fontWeight: 800, mt: 0.5 }}>{amount}</Typography>
    <Box sx={{ mt: 1, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.15)' }}>
      <Box sx={{ width: '70%', height: '100%', borderRadius: 3, background: 'rgba(255,255,255,0.45)' }} />
    </Box>
  </Box>
);

const Feature = ({ icon, title, text, delay }) => (
  <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', ...enter(delay) }}>
    <Box sx={{
      width: 36, height: 36, borderRadius: 2, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
    }}>
      {icon}
    </Box>
    <Box>
      <Typography sx={{ color: 'white', fontWeight: 700, fontSize: 15 }}>{title}</Typography>
      <Typography sx={{ color: 'rgba(255,255,255,0.7)', fontSize: 13.5 }}>{text}</Typography>
    </Box>
  </Box>
);

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const passwordRef = useRef(null);
  const redirectTimer = useRef(null);

  // Cancel the pending redirect if the page is left before it fires.
  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const checkCapsLock = (e) => {
    if (typeof e.getModifierState === 'function') setCapsLock(e.getModifierState('CapsLock'));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || success) return;
    setLoading(true);
    try {
      const res = await authAPI.login(form);
      login({ username: res.data.username, email: res.data.email, role: res.data.role }, res.data.token);
      setSuccess(true);
      toast.success(`Welcome back, ${res.data.username}!`);
      // Let the success animation play briefly before leaving the page.
      redirectTimer.current = setTimeout(() => navigate('/dashboard'), 600);
    } catch (err) {
      setShaking(true);
      toast.error(errorMessage(err, 'Invalid credentials'));
      // Put the cursor back in the password field, ready to retype.
      passwordRef.current?.focus();
      passwordRef.current?.select();
    } finally {
      setLoading(false);
    }
  };

  const fieldSx = {
    '& .MuiOutlinedInput-root': {
      transition: 'box-shadow 0.25s, transform 0.25s',
      background: 'rgba(255,255,255,0.9)',
      '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(92,107,192,0.18)' },
    },
  };

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex',
      position: 'relative',
      overflow: 'hidden',
      background: 'linear-gradient(-45deg, #1a1a2e, #16213e, #0f3460, #3949ab, #5e35b1)',
      backgroundSize: '400% 400%',
      animation: `${gradientShift} 18s ease infinite`,
      ...reducedMotion,
    }}>
      <Blob size={420} color="#7c4dff" top={-120} right={-80} duration={16} />
      <Blob size={360} color="#3f51b5" bottom={-120} left={-100} duration={20} delay={2} />
      <Blob size={260} color="#00bcd4" top="40%" left="38%" duration={24} delay={4} />

      {/* ---------- Brand panel (desktop only) ---------- */}
      <Box sx={{
        flex: 1.1, position: 'relative', zIndex: 1,
        display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'center',
        px: { md: 6, lg: 10 }, py: 6,
      }}>
        <Box sx={{ maxWidth: 460 }}>
          <Typography sx={{ ...enter(100), color: 'rgba(255,255,255,0.7)', fontWeight: 700, letterSpacing: 2, fontSize: 13 }}>
            BILLAPP · INVOICE MANAGEMENT
          </Typography>
          <Typography variant="h3" sx={{ ...enter(200), color: 'white', fontWeight: 800, mt: 1.5, lineHeight: 1.15 }}>
            Create, send and track invoices{' '}
            <Box component="span" sx={{
              background: 'linear-gradient(90deg, #80d8ff, #b388ff)',
              WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            }}>
              in seconds.
            </Box>
          </Typography>
          <Box sx={{ display: 'grid', gap: 2.25, mt: 4 }}>
            <Feature delay={350} icon={<Bolt sx={{ color: '#ffd54f' }} />}
              title="Fast billing" text="Reuse previous items and let totals and tax calculate themselves." />
            <Feature delay={450} icon={<PictureAsPdf sx={{ color: '#ff8a80' }} />}
              title="Professional PDFs" text="Download or email a polished invoice in one click." />
            <Feature delay={550} icon={<WhatsApp sx={{ color: '#69f0ae' }} />}
              title="Share on WhatsApp" text="Send the invoice summary straight to your customer." />
          </Box>
        </Box>

        <Box sx={{ position: 'relative', height: 290, mt: 5, maxWidth: 520 }}>
          <SampleInvoice number="INV-1024" customer="Acme Traders" amount="₹12,500" status="PAID"
            color="rgba(105,240,174,0.35)" rot="-6deg" top={0} left={0} delay={0} />
          <SampleInvoice number="INV-1025" customer="Blue Fern Studio" amount="₹48,200" status="PENDING"
            color="rgba(255,213,79,0.35)" rot="4deg" top={22} left={250} delay={1.5} />
          <SampleInvoice number="INV-1026" customer="Northwind Co." amount="₹7,850" status="DRAFT"
            color="rgba(255,255,255,0.25)" rot="-2deg" top={158} left={120} delay={3} />
        </Box>
      </Box>

      {/* ---------- Sign-in card ---------- */}
      <Box sx={{
        flex: 1, position: 'relative', zIndex: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2,
      }}>
        <Box
          // Shake without remounting the card (a remount would replay the entrance
          // animation and move focus). animationend bubbles up from the children's
          // animations too, so only react to this element's own shake.
          onAnimationEnd={(e) => { if (e.target === e.currentTarget) setShaking(false); }}
          sx={{
            width: '100%', maxWidth: 420,
            animation: shaking ? `${shake} 0.5s cubic-bezier(.36,.07,.19,.97) both` : 'none',
            ...reducedMotion,
          }}
        >
          <Card sx={{
            ...enter(150),
            background: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255,255,255,0.6)',
            boxShadow: '0 24px 64px rgba(10,10,40,0.45)',
            borderRadius: 4,
          }}>
            <CardContent sx={{ p: { xs: 3, sm: 4.5 } }}>
              <Box sx={{ textAlign: 'center', mb: 3.5 }}>
                <Box sx={{
                  ...enter(250),
                  width: 68, height: 68, borderRadius: 3.5, mx: 'auto', mb: 2,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'linear-gradient(135deg, #3f51b5, #7c4dff)',
                  animation: `${riseIn} 0.6s ease 250ms forwards, ${glow} 3.5s ease-in-out 1s infinite`,
                  transition: 'transform 0.6s cubic-bezier(.2,.8,.2,1)',
                  '&:hover': { transform: 'rotate(360deg) scale(1.05)' },
                  // Keep it visible when animations are off (enter() starts at opacity 0).
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 1, transition: 'none' },
                }}>
                  <ReceiptLong sx={{ color: 'white', fontSize: 34 }} />
                </Box>
                <Typography variant="h4" sx={{ ...enter(320), fontWeight: 800, color: 'primary.dark' }}>
                  Welcome back
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ ...enter(380), mt: 0.5 }}>
                  Sign in to manage your invoices
                </Typography>
              </Box>

              <Box component="form" onSubmit={handleSubmit}>
                <Box sx={enter(450)}>
                  <TextField
                    fullWidth label="Username" name="username" autoComplete="username" autoFocus
                    value={form.username} onChange={handleChange} required sx={{ ...fieldSx, mb: 2.25 }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start"><PersonOutline color="action" /></InputAdornment>
                      ),
                    }}
                  />
                </Box>
                <Box sx={enter(520)}>
                  <TextField
                    fullWidth label="Password" name="password" autoComplete="current-password"
                    inputRef={passwordRef}
                    type={showPass ? 'text' : 'password'}
                    value={form.password} onChange={handleChange} required
                    onKeyDown={checkCapsLock} onKeyUp={checkCapsLock} onBlur={() => setCapsLock(false)}
                    sx={{ ...fieldSx, mb: capsLock ? 1 : 3 }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start"><LockOutlined color="action" /></InputAdornment>
                      ),
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            onClick={() => setShowPass(!showPass)} edge="end"
                            aria-label={showPass ? 'Hide password' : 'Show password'}
                          >
                            {showPass ? <VisibilityOff /> : <Visibility />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                  />
                  <Fade in={capsLock} unmountOnExit>
                    <Typography variant="caption" sx={{
                      display: 'flex', alignItems: 'center', gap: 0.5, color: 'warning.main', mb: 2, fontWeight: 600,
                    }}>
                      <KeyboardCapslock sx={{ fontSize: 16 }} /> Caps Lock is on
                    </Typography>
                  </Fade>
                </Box>

                <Box sx={enter(600)}>
                  <Button
                    fullWidth type="submit" variant="contained" size="large"
                    disabled={loading}
                    sx={{
                      position: 'relative', overflow: 'hidden',
                      py: 1.6, fontSize: '1rem', fontWeight: 700, borderRadius: 2.5,
                      background: success
                        ? 'linear-gradient(135deg, #2e7d32, #43a047)'
                        : 'linear-gradient(135deg, #3f51b5, #7c4dff)',
                      boxShadow: '0 10px 24px rgba(92,107,192,0.45)',
                      transition: 'transform 0.2s, box-shadow 0.2s, background 0.4s',
                      '&:hover': {
                        transform: 'translateY(-2px)',
                        boxShadow: '0 14px 32px rgba(92,107,192,0.55)',
                        background: success
                          ? 'linear-gradient(135deg, #2e7d32, #43a047)'
                          : 'linear-gradient(135deg, #3949ab, #651fff)',
                      },
                      '&:active': { transform: 'translateY(0)' },
                      '&::after': {
                        content: '""', position: 'absolute', top: 0, left: '-60%',
                        width: '40%', height: '100%', transform: 'skewX(-20deg)',
                        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)',
                      },
                      '&:hover::after': { animation: `${shine} 0.9s ease` },
                      '&.Mui-disabled': { color: 'white', opacity: 0.85 },
                      ...reducedMotion,
                    }}
                  >
                    {success ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <CheckCircle /> Signed in
                      </Box>
                    ) : loading ? (
                      <CircularProgress size={22} color="inherit" />
                    ) : 'Sign In'}
                  </Button>
                </Box>
              </Box>

              <Divider sx={{ my: 3, ...enter(680) }} />
              <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', ...enter(720) }}>
                Need an account? Ask your administrator.
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </Box>
    </Box>
  );
}
