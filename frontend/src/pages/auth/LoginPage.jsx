import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  brand, enter, fadeUp, shimmer, pulseGlow, iconSettle, ripple, Marquee, DrawnUnderline, Sparkle,
} from '../../utils/motion.jsx';

// ---------- Animations (login page only) ----------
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
const rise = keyframes`
  0%   { transform: translateY(0) scale(0.6); opacity: 0; }
  15%  { opacity: 1; }
  100% { transform: translateY(-110vh) scale(1.1); opacity: 0; }
`;
const spin = keyframes`
  to { transform: rotate(360deg); }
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
// No filter/blur here: Chrome stops painting background-clip:text gradients inside a filtered element.
const wordIn = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to   { opacity: 1; transform: none; }
`;
const bounce = keyframes`
  0%, 100% { transform: translateY(0); }
  40%      { transform: translateY(-6px); }
  70%      { transform: translateY(-2px); }
`;
const pulseDot = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50%      { transform: scale(1.6); opacity: 0.4; }
`;

const ROTATING_PHRASES = ['in seconds.', 'on WhatsApp.', 'beautifully.'];

// Real BillApp features for the scrolling strip.
const FEATURE_TICKER = [
  'Auto totals & tax', 'PDF in one click', 'Email invoices', 'WhatsApp sharing',
  'Smart item suggestions', 'Clone past bills', 'Encrypted sign-in', 'Paid / pending tracking',
];

// ---------- Decorative pieces ----------
const Blob = ({ size, color, top, left, right, bottom, duration, delay = 0 }) => (
  <Box aria-hidden sx={{
    position: 'absolute', width: size, height: size, borderRadius: '50%',
    background: color, filter: 'blur(70px)', opacity: 0.5,
    top, left, right, bottom, pointerEvents: 'none',
    animation: `${drift} ${duration}s ease-in-out ${delay}s infinite`,
  }} />
);

/** Small gold sparkles rising slowly across the background. */
const Sparkles = () => {
  // Fixed pseudo-random layout so it does not change on every render.
  const dots = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: `${(i * 37) % 100}%`,
    size: 3 + ((i * 7) % 5),
    duration: 9 + ((i * 13) % 9),
    delay: -((i * 11) % 14),
    opacity: 0.35 + ((i * 3) % 5) / 10,
  })), []);
  return (
    <Box aria-hidden sx={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {dots.map((d, i) => (
        <Box key={i} sx={{
          position: 'absolute', bottom: -10, left: d.left, width: d.size, height: d.size, borderRadius: '50%',
          background: brand.goldLight, boxShadow: `0 0 ${d.size * 3}px ${brand.gold}`, opacity: d.opacity,
          animation: `${rise} ${d.duration}s linear ${d.delay}s infinite`,
        }} />
      ))}
    </Box>
  );
};

// Sample invoice cards that float on the brand panel (illustrative only, not real data).
// The outer box floats (animation); the inner box reacts to hover. They are separate because
// a running animation's transform would override a hover transform on the same element.
const SampleInvoice = ({ number, customer, amount, status, color, rot, top, left, delay }) => (
  <Box aria-hidden sx={{
    position: 'absolute', top, left, '--rot': rot, zIndex: 1,
    animation: `${floatCard} 6s ease-in-out ${delay}s infinite`,
    '&:hover': { zIndex: 3, animationPlayState: 'paused' },
  }}>
  <Box sx={{
    width: 210, p: 2, borderRadius: 3,
    background: 'rgba(255,255,255,0.09)',
    border: '1px solid rgba(243,217,164,0.22)',
    backdropFilter: 'blur(12px)',
    boxShadow: '0 12px 32px rgba(0,0,0,0.3)',
    color: 'white', cursor: 'default',
    transition: 'transform 0.35s cubic-bezier(.2,.8,.2,1), box-shadow 0.35s',
    '&:hover': {
      transform: 'rotate(calc(var(--rot) * -1)) scale(1.08) translateY(-6px)',
      boxShadow: `0 20px 40px rgba(0,0,0,0.4), 0 0 0 1px ${brand.gold}88`,
    },
  }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
      <Typography variant="caption" sx={{ opacity: 0.8, fontWeight: 600 }}>{number}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, px: 1, py: 0.25, borderRadius: 1, fontSize: 11, fontWeight: 700, background: color }}>
        <Box sx={{ width: 6, height: 6, borderRadius: '50%', background: 'white', animation: `${pulseDot} 1.8s ease-in-out infinite` }} />
        {status}
      </Box>
    </Box>
    <Typography variant="body2" sx={{ opacity: 0.85 }}>{customer}</Typography>
    <Typography variant="h6" sx={{ fontWeight: 800, mt: 0.5 }}>{amount}</Typography>
    <Box sx={{ mt: 1, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.15)', overflow: 'hidden' }}>
      <Box sx={{
        width: '70%', height: '100%', borderRadius: 3,
        background: `linear-gradient(90deg, ${brand.goldLight}, ${brand.gold}, ${brand.goldLight})`,
        backgroundSize: '200% 100%', animation: `${shimmer} 3s linear infinite`,
      }} />
    </Box>
  </Box>
  </Box>
);

const Feature = ({ icon, title, text, delay }) => (
  <Box sx={{
    display: 'flex', gap: 1.5, alignItems: 'flex-start', ...enter(delay),
    '&:hover .feature-icon': { animation: `${bounce} 0.6s ease`, borderColor: `${brand.gold}99` },
  }}>
    <Box className="feature-icon" sx={{
      width: 38, height: 38, borderRadius: 2, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.18)',
      transition: 'border-color 0.3s',
    }}>
      {React.cloneElement(icon, {
        sx: { ...icon.props.sx, animation: `${iconSettle} 0.9s cubic-bezier(.2,.8,.2,1) ${delay + 150}ms both` },
      })}
    </Box>
    <Box>
      <Typography sx={{ color: 'white', fontWeight: 700, fontSize: 15 }}>{title}</Typography>
      <Typography sx={{ color: 'rgba(255,255,255,0.7)', fontSize: 13.5 }}>{text}</Typography>
    </Box>
  </Box>
);

/** Headline whose words appear one by one, ending with a phrase that rotates every few seconds. */
const Headline = () => {
  const [phrase, setPhrase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhrase((p) => (p + 1) % ROTATING_PHRASES.length), 2600);
    return () => clearInterval(id);
  }, []);
  const words = ['Create,', 'send', 'and', 'track', 'invoices'];
  return (
    <Typography variant="h3" component="h1" sx={{ color: 'white', fontWeight: 800, mt: 1.5, lineHeight: 1.15 }}>
      {words.map((w, i) => (
        <Box key={w} component="span" sx={{
          display: 'inline-block', mr: '0.28em',
          animation: `${wordIn} 0.6s cubic-bezier(.2,.8,.2,1) ${200 + i * 110}ms both`,
        }}>
          {w === 'invoices' ? <DrawnUnderline delayMs={1100} thickness={5}>{w}</DrawnUnderline> : w}
        </Box>
      ))}
      <Box component="span" sx={{ display: 'inline-block', animation: `${wordIn} 0.6s ease ${200 + words.length * 110}ms both` }}>
        {/* Outer span fades each new phrase in; the inner span holds the gradient text. Kept
            separate because Chrome can fail to paint background-clip:text on an element whose
            opacity is animating. */}
        <Box key={phrase} component="span" sx={{ display: 'inline-block', animation: `${wordIn} 0.5s ease both` }}>
          <Box component="span" sx={{
            background: `linear-gradient(90deg, ${brand.goldLight}, ${brand.gold}, #ffffff, ${brand.gold})`,
            backgroundSize: '200% 100%',
            WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            animation: `${shimmer} 4s linear infinite`,
          }}>
            {ROTATING_PHRASES[phrase]}
          </Box>
        </Box>
      </Box>
    </Typography>
  );
};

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
  const spotlightRef = useRef(null);
  const spotlightFrame = useRef(0);
  const [ripples, setRipples] = useState([]);

  // Gold spotlight follows the mouse. Moved directly on the element in an animation frame
  // (no React state), so mouse movement does not re-render the page.
  const moveSpotlight = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const { clientX: x, clientY: y } = e;
    cancelAnimationFrame(spotlightFrame.current);
    spotlightFrame.current = requestAnimationFrame(() => {
      const el = spotlightRef.current;
      if (el) {
        el.style.opacity = '1';
        el.style.transform = `translate3d(${x - 200}px, ${y - 200}px, 0)`;
      }
    });
  };
  useEffect(() => () => cancelAnimationFrame(spotlightFrame.current), []);

  // Ring that expands where you click, removed when its animation ends.
  const addRipple = (e) => {
    const id = Date.now() + Math.random();
    setRipples((r) => [...r.slice(-5), { id, x: e.clientX, y: e.clientY }]);
  };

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
      transition: 'box-shadow 0.25s',
      background: 'rgba(255,255,255,0.92)',
      '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(139,30,46,0.16)' },
      '&.Mui-focused .MuiInputAdornment-positionStart svg': { color: brand.main, transform: 'scale(1.15)' },
      '& .MuiInputAdornment-positionStart svg': { transition: 'transform 0.25s, color 0.25s' },
    },
  };

  return (
    <Box
      onPointerMove={moveSpotlight}
      onPointerDown={addRipple}
      sx={{
      minHeight: '100vh',
      display: 'flex',
      position: 'relative',
      overflow: 'hidden',
      // Static gradient: the drifting blobs (transform only) provide the motion. Animating
      // background-position here would repaint the whole screen every frame.
      background: `linear-gradient(-45deg, ${brand.wine}, ${brand.deep} 35%, ${brand.dark} 65%, #3b0d17)`,
    }}>
      <Blob size={440} color={brand.light} top={-140} right={-90} duration={16} />
      <Blob size={380} color={brand.main} bottom={-140} left={-110} duration={20} delay={2} />
      <Blob size={280} color={brand.gold} top="42%" left="40%" duration={24} delay={4} />
      <Sparkles />

      {/* Mouse spotlight (desktop) and click ripples */}
      <Box ref={spotlightRef} aria-hidden sx={{
        position: 'fixed', top: 0, left: 0, width: 400, height: 400, borderRadius: '50%',
        background: `radial-gradient(circle, ${brand.gold}2e 0%, ${brand.light}14 40%, transparent 70%)`,
        pointerEvents: 'none', zIndex: 0, opacity: 0, transition: 'opacity 0.4s',
        willChange: 'transform',
      }} />
      {ripples.map((r) => (
        <Box key={r.id} aria-hidden
          onAnimationEnd={() => setRipples((list) => list.filter((x) => x.id !== r.id))}
          sx={{
            position: 'fixed', left: r.x, top: r.y, width: 18, height: 18, borderRadius: '50%',
            border: `2px solid ${brand.goldLight}`, pointerEvents: 'none', zIndex: 5,
            animation: `${ripple} 0.7s ease-out forwards`,
          }}
        />
      ))}

      {/* ---------- Brand panel (desktop only) ---------- */}
      <Box sx={{
        flex: 1.1, position: 'relative', zIndex: 1,
        display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'center',
        px: { md: 6, lg: 10 }, py: 6,
      }}>
        <Box sx={{ maxWidth: 470 }}>
          <Typography sx={{ ...enter(100), color: brand.goldLight, fontWeight: 700, letterSpacing: 2, fontSize: 13 }}>
            BILLAPP · INVOICE MANAGEMENT
          </Typography>
          <Headline />
          <Box sx={{ display: 'grid', gap: 2.25, mt: 4 }}>
            <Feature delay={900} icon={<Bolt sx={{ color: brand.gold }} />}
              title="Fast billing" text="Reuse previous items and let totals and tax calculate themselves." />
            <Feature delay={1000} icon={<PictureAsPdf sx={{ color: '#ffb4a8' }} />}
              title="Professional PDFs" text="Download or email a polished invoice in one click." />
            <Feature delay={1100} icon={<WhatsApp sx={{ color: '#7ee2a8' }} />}
              title="Share on WhatsApp" text="Send the invoice summary straight to your customer." />
          </Box>
        </Box>

        <Box sx={{ position: 'relative', height: 290, mt: 5, maxWidth: 520, ...enter(1200) }}>
          <SampleInvoice number="INV-1024" customer="Acme Traders" amount="₹12,500" status="PAID"
            color="rgba(46,125,50,0.55)" rot="-6deg" top={0} left={0} delay={0} />
          <SampleInvoice number="INV-1025" customer="Blue Fern Studio" amount="₹48,200" status="PENDING"
            color="rgba(224,177,92,0.55)" rot="4deg" top={22} left={250} delay={1.5} />
          <SampleInvoice number="INV-1026" customer="Northwind Co." amount="₹7,850" status="DRAFT"
            color="rgba(255,255,255,0.22)" rot="-2deg" top={158} left={120} delay={3} />
        </Box>

        <Box sx={{ mt: 4, maxWidth: 560, ...enter(1400) }}>
          <Marquee
            items={FEATURE_TICKER}
            secondsPerItem={3}
            renderItem={(text) => (
              <Box sx={{
                display: 'flex', alignItems: 'center', gap: 1, px: 1.75, py: 0.75, borderRadius: 99,
                border: `1px solid ${brand.gold}55`, background: 'rgba(255,255,255,0.06)',
                color: brand.goldLight, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
              }}>
                <Box component="span" sx={{ color: brand.gold }}>✦</Box>{text}
              </Box>
            )}
          />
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
          }}
        >
          {/* Sparkles at the card corners; a burst around it when sign-in succeeds */}
          <Box aria-hidden sx={{ position: 'relative', height: 0, zIndex: 2 }}>
            <Sparkle size={18} delay={0.2} sx={{ top: -8, left: -8 }} />
            <Sparkle size={12} delay={1.1} sx={{ top: 30, right: -14 }} />
            <Sparkle size={14} delay={1.9} sx={{ top: 520, left: -16 }} />
            {success && [0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
              <Sparkle key={deg} size={16} duration={1.2} delay={i * 0.04} sx={{
                top: 300 + Math.sin(deg * Math.PI / 180) * 300,
                left: `calc(50% + ${Math.round(Math.cos(deg * Math.PI / 180) * 230)}px)`,
                animationIterationCount: 1,
              }} />
            ))}
          </Box>
          {/* Animated maroon-gold border around the card */}
          <Box sx={{
            p: '2px', borderRadius: '22px',
            background: `linear-gradient(120deg, ${brand.gold}, ${brand.light}, ${brand.goldLight}, ${brand.main}, ${brand.gold})`,
            backgroundSize: '300% 300%',
            boxShadow: '0 24px 64px rgba(20,0,6,0.55)',
            animation: `${fadeUp} 0.7s cubic-bezier(.2,.8,.2,1) 150ms both, ${gradientShift} 8s ease infinite`,
          }}>
            <Card sx={{
              background: 'rgba(255,250,250,0.96)',
              backdropFilter: 'blur(20px)',
              border: 'none',
              borderRadius: '20px',
              boxShadow: 'none',
              '&:hover': { boxShadow: 'none' },
            }}>
              <CardContent sx={{ p: { xs: 3, sm: 4.5 } }}>
                <Box sx={{ textAlign: 'center', mb: 3.5 }}>
                  {/* Logo with a rotating gold ring */}
                  <Box sx={{ ...enter(250), position: 'relative', width: 80, height: 80, mx: 'auto', mb: 2 }}>
                    <Box aria-hidden sx={{
                      position: 'absolute', inset: 0, borderRadius: '50%',
                      background: `conic-gradient(${brand.gold}, transparent 30%, ${brand.light} 55%, transparent 75%, ${brand.gold})`,
                      animation: `${spin} 4s linear infinite`,
                    }} />
                    <Box sx={{
                      position: 'absolute', inset: 5, borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: `linear-gradient(135deg, ${brand.dark}, ${brand.main} 60%, ${brand.light})`,
                      ...pulseGlow('rgba(224,177,92,0.75)', '0 8px 24px rgba(139,30,46,0.55)', 3.5),
                      transition: 'transform 0.6s cubic-bezier(.2,.8,.2,1)',
                      '&:hover': { transform: 'rotate(360deg) scale(1.05)' },
                    }}>
                      <ReceiptLong sx={{ color: brand.goldLight, fontSize: 34 }} />
                    </Box>
                  </Box>
                  <Typography variant="h4" sx={{ ...enter(320), fontWeight: 800, color: brand.dark }}>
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
                        backgroundImage: success
                          ? 'linear-gradient(135deg, #2e7d32, #43a047)'
                          : `linear-gradient(135deg, ${brand.dark}, ${brand.main} 55%, ${brand.light})`,
                        backgroundSize: '200% 200%',
                        boxShadow: '0 10px 24px rgba(139,30,46,0.45)',
                        transition: 'transform 0.2s, box-shadow 0.2s, background-position 0.5s',
                        '&:hover': {
                          transform: 'translateY(-2px)',
                          backgroundPosition: '100% 50%',
                          boxShadow: `0 14px 32px rgba(139,30,46,0.55), 0 0 0 2px ${brand.gold}55`,
                          backgroundImage: success
                            ? 'linear-gradient(135deg, #2e7d32, #43a047)'
                            : `linear-gradient(135deg, ${brand.dark}, ${brand.main} 55%, ${brand.light})`,
                        },
                        '&:active': { transform: 'translateY(0) scale(0.98)' },
                        '&::after': {
                          content: '""', position: 'absolute', top: 0, left: '-60%',
                          width: '40%', height: '100%', transform: 'skewX(-20deg)',
                          background: 'linear-gradient(90deg, transparent, rgba(255,235,200,0.45), transparent)',
                        },
                        '&:hover::after': { animation: `${shine} 0.9s ease` },
                        '&.Mui-disabled': {
                          color: 'white', opacity: 0.85,
                          backgroundImage: `linear-gradient(135deg, ${brand.dark}, ${brand.main})`,
                        },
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
    </Box>
  );
}
