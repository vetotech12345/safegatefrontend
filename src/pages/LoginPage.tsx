import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { USE_MOCK } from '../api/client';
import { ApiError } from '../api/errors';
import { Button, Field, Input, errorMessage } from '../components/ui';
import { Icon } from '../components/icons';

export function LoginPage() {
  const { user, requestOtp, verifyOtp } = useAuth();
  const [mobile, setMobile] = useState(USE_MOCK ? '9876500100' : '');
  const [otp, setOtp] = useState('');
  const [requestId, setRequestId] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  if (user) return <Navigate to="/" replace />;

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (!/^[6-9]\d{9}$/.test(mobile)) return setError('Enter a valid 10-digit mobile number.');
    setBusy(true);
    setError(null);
    try {
      const res = await requestOtp(mobile);
      setRequestId(res.requestId);
      setResendIn(res.resendAfterSeconds);
      setOtp('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code.');
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(mobile, otp, requestId!);
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError && err.code === 'OTP_EXPIRED') setRequestId(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-panel">
        <div className="brand">
          <div className="brand-mark lg"><Icon name="shield" size={22} /></div>
          <div>
            <div className="brand-name">SafeGate</div>
            <div className="brand-sub">Society admin dashboard</div>
          </div>
        </div>
        {!requestId ? (
          <form onSubmit={sendCode} className="stack">
            <div>
              <h1>Sign in</h1>
              <p className="muted">We'll send a one-time code to your registered mobile number.</p>
            </div>
            <Field label="Mobile number">
              <div className="input-prefix">
                <span>+91</span>
                <Input inputMode="numeric" autoComplete="tel-national" maxLength={10} value={mobile} autoFocus
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} placeholder="98765 43210" />
              </div>
            </Field>
            {error && <div className="alert">{error}</div>}
            <Button variant="primary" type="submit" loading={busy} className="block">Send code</Button>
          </form>
        ) : (
          <form onSubmit={verify} className="stack">
            <div>
              <h1>Enter code</h1>
              <p className="muted">Sent to +91 {mobile}. <button type="button" className="link" onClick={() => { setRequestId(null); setError(null); }}>Change number</button></p>
            </div>
            <Field label="6-digit code">
              <Input className="input otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} autoFocus
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
            </Field>
            {error && <div className="alert">{error}</div>}
            <Button variant="primary" type="submit" loading={busy} className="block">Verify and sign in</Button>
            <Button type="button" variant="ghost" disabled={resendIn > 0 || busy} onClick={() => sendCode()}>
              {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
            </Button>
          </form>
        )}
        {USE_MOCK && (
          <div className="demo-note">
            <strong>Demo mode.</strong> Use <code>9876500100</code> (society admin) and code <code>123456</code>.
            {' '}<code>9876500101</code> is an admin of three societies, to try the society switcher with parking data.
          </div>
        )}
      </div>
      <div className="login-art" aria-hidden="true">
        <div className="login-art-inner">
          <h2>Every gate, every flat, one place.</h2>
          <p>Approve residents, manage guards, follow up on complaints and publish notices for your society.</p>
        </div>
      </div>
    </div>
  );
}
