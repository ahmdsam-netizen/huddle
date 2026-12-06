import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Coffee, Sparkles, MessageCircle, CalendarCheck, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";

export default function AuthPage() {
  const { login, register, demoUsers, demoLogin } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [headline, setHeadline] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({ name, email, password, headline, location });
      }
      navigate("/feed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (userId: number) => {
    setError("");
    setSubmitting(true);
    try {
      await demoLogin(userId);
      navigate("/feed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#141210] flex flex-col lg:flex-row">
      {/* Left Story Panel */}
      <div className="lg:w-1/2 p-8 sm:p-12 lg:p-16 flex flex-col justify-between bg-[#1F1D1A] dark:bg-[#191613] text-[#FAF7F2] lg:dark:border-r lg:dark:border-[#2C2722]">
        <div>
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 rounded-xl bg-[#C85A3A] text-white flex items-center justify-center">
              <Coffee className="w-5 h-5" />
            </div>
            <span className="font-display text-2xl font-bold tracking-tight">Huddle</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-tight tracking-tight mb-6">
            Curious minds meet over <span className="text-[#E89275]">Knowledge Dates</span>.
          </h1>
          <p className="text-[#C7BEB0] text-base sm:text-lg leading-relaxed max-w-lg mb-10">
            Start a Huddle around a topic you want to explore or share. Folks who resonate say{" "}
            <span className="text-[#FAF7F2] font-medium">“Count Me In”</span>. Approve who you vibe
            with, gather everyone in the Huddle group, and lock in a coffee or video date.
          </p>

          <div className="space-y-4 max-w-md">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-[#E89275]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="font-medium text-sm">Low-pressure & topic-first</p>
                <p className="text-xs text-[#A39A8E]">
                  Every huddle starts around a concrete curiosity or topic.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-[#E89275]">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="font-medium text-sm">Approved joiners share the same group</p>
                <p className="text-xs text-[#A39A8E]">
                  Host approves interested folks into the Huddle's group chat.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-[#E89275]">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="font-medium text-sm">Agree on a Knowledge Date right in chat</p>
                <p className="text-xs text-[#A39A8E]">
                  Propose a time, café or Meet link, and confirm it together.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#7D756B] mt-10">
          Built for curious builders, learners, and coffee-chat regulars.
        </p>
      </div>

      {/* Right Auth & Demo Panel */}
      <div className="lg:w-1/2 p-6 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md space-y-8">
          <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-6 sm:p-8 shadow-xs">
            <div className="flex gap-2 p-1 bg-[#F3EDE3] dark:bg-[#26221E] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                  mode === "login"
                    ? "bg-white dark:bg-[#181512] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-xs"
                    : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                  mode === "register"
                    ? "bg-white dark:bg-[#181512] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-xs"
                    : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F2C6B6] dark:border-[#5C3529] text-[#B34B2D] dark:text-[#F2A88F] text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                        Headline
                      </label>
                      <input
                        type="text"
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="Designer & Baker"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                        City / Remote
                      </label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Mumbai / Remote"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting
                  ? "One moment..."
                  : mode === "login"
                    ? "Sign In to Huddle"
                    : "Create Account"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {demoUsers.length > 0 && (
            <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-3">
                Or jump in instantly with a Demo Persona
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {demoUsers.map((du) => (
                  <button
                    key={du.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemo(du.id)}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border border-[#EAE3D7] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] hover:border-[#C85A3A] dark:hover:border-[#E89275] hover:bg-white dark:hover:bg-[#2B2621] text-left transition-all"
                  >
                    <Avatar name={du.name} color={du.avatar_color} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] truncate">{du.name}</p>
                      <p className="text-[11px] text-[#7A7164] dark:text-[#A59B8E] truncate">{du.location}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
