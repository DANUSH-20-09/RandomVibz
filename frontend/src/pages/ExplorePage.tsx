import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

interface UserPreview {
  id: string;
  username: string;
  avatarUrl: string | null;
  country: string | null;
  language: string;
  status: string;
  isOnline: boolean;
}

export function ExplorePage() {
  const { isAuthenticated } = useAuth();
  const [users, setUsers] = useState<UserPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    country: '',
    language: 'en',
    onlineOnly: true,
  });

  // Mock data for now - replace with real API call
  useEffect(() => {
    const mockUsers: UserPreview[] = [
      { id: '1', username: 'alex_wanderer', avatarUrl: null, country: 'US', language: 'en', status: 'ONLINE', isOnline: true },
      { id: '2', username: 'sophie_travels', avatarUrl: null, country: 'GB', language: 'en', status: 'ONLINE', isOnline: true },
      { id: '3', username: 'marco_polo', avatarUrl: null, country: 'IT', language: 'it', status: 'ONLINE', isOnline: true },
      { id: '4', username: 'yuki_sakura', avatarUrl: null, country: 'JP', language: 'ja', status: 'ONLINE', isOnline: true },
      { id: '5', username: 'carlos_rio', avatarUrl: null, country: 'BR', language: 'pt', status: 'ONLINE', isOnline: true },
      { id: '6', username: 'priya_sharma', avatarUrl: null, country: 'IN', language: 'hi', status: 'ONLINE', isOnline: true },
      { id: '7', username: 'hans_berlin', avatarUrl: null, country: 'DE', language: 'de', status: 'ONLINE', isOnline: true },
      { id: '8', username: 'marie_paris', avatarUrl: null, country: 'FR', language: 'fr', status: 'ONLINE', isOnline: true },
      { id: '9', username: 'david_sydney', avatarUrl: null, country: 'AU', language: 'en', status: 'OFFLINE', isOnline: false },
      { id: '10', username: 'lisa_toronto', avatarUrl: null, country: 'CA', language: 'en', status: 'OFFLINE', isOnline: false },
    ];
    setUsers(mockUsers);
    setLoading(false);
  }, []);

  const filteredUsers = users.filter(user => {
    if (filters.onlineOnly && !user.isOnline) return false;
    if (filters.country && user.country !== filters.country) return false;
    if (filters.language && user.language !== filters.language) return false;
    return true;
  });

  const COUNTRIES = [
    { code: '', name: 'All Countries' },
    { code: 'US', name: 'United States' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'CA', name: 'Canada' },
    { code: 'AU', name: 'Australia' },
    { code: 'DE', name: 'Germany' },
    { code: 'FR', name: 'France' },
    { code: 'JP', name: 'Japan' },
    { code: 'BR', name: 'Brazil' },
    { code: 'IN', name: 'India' },
  ];

  const LANGUAGES = [
    { code: '', name: 'All Languages' },
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'ja', name: 'Japanese' },
    { code: 'pt', name: 'Portuguese' },
    { code: 'ko', name: 'Korean' },
    { code: 'zh', name: 'Chinese' },
    { code: 'it', name: 'Italian' },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold mb-2">Explore People</h1>
        <p className="text-dark-100">Discover users online now and start a conversation</p>
      </div>

      {/* Filters */}
      <div className="card p-4 md:p-6">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex flex-wrap gap-3">
            <select
              value={filters.country}
              onChange={(e) => setFilters(f => ({ ...f, country: e.target.value }))}
              className="input text-sm py-2 px-3 w-auto min-w-[150px]"
            >
              {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            <select
              value={filters.language}
              onChange={(e) => setFilters(f => ({ ...f, language: e.target.value }))}
              className="input text-sm py-2 px-3 w-auto min-w-[150px]"
            >
              {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
            <label className="flex items-center gap-2 cursor-pointer text-sm text-dark-100">
              <input
                type="checkbox"
                checked={filters.onlineOnly}
                onChange={(e) => setFilters(f => ({ ...f, onlineOnly: e.target.checked }))}
                className="w-4 h-4 rounded border-dark-300 text-primary-500 focus:ring-primary-500 bg-dark-400"
              />
              Online only
            </label>
          </div>
          <div className="text-sm text-dark-100">
            {filteredUsers.length} {filteredUsers.length === 1 ? 'user' : 'users'} found
          </div>
        </div>
      </div>

      {/* Users Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="card p-6 animate-pulse">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-dark-300" />
              <div className="h-6 w-3/4 mx-auto mb-2 bg-dark-300 rounded" />
              <div className="h-4 w-1/2 mx-auto bg-dark-300 rounded" />
            </div>
          ))}
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="card p-12 text-center">
          <svg className="w-16 h-16 mx-auto mb-4 text-dark-200" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <h3 className="font-semibold text-lg mb-2">No users found</h3>
          <p className="text-dark-100 mb-4">Try adjusting your filters or check back later</p>
          <button onClick={() => setFilters({ country: '', language: 'en', onlineOnly: true })} className="btn-secondary">
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredUsers.map((user) => (
            <Link
              key={user.id}
              to={`/user/${user.id}`}
              className="card-hover p-4 group"
            >
              <div className="relative w-20 h-20 mx-auto mb-4">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.username} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center">
                    <span className="text-2xl font-bold text-white">{user.username[0].toUpperCase()}</span>
                  </div>
                )}
                <span className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-dark-500 ${user.isOnline ? 'bg-green-400' : 'bg-dark-200'}`} />
              </div>
              <div className="text-center">
                <h3 className="font-semibold truncate">@{user.username}</h3>
                <div className="flex items-center justify-center gap-2 mt-2 text-sm text-dark-100">
                  {user.country && (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-300/50">
                      <span>{getCountryFlag(user.country)}</span>
                      {COUNTRIES.find(c => c.code === user.country)?.name || user.country}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-dark-300/50">{user.language.toUpperCase()}</span>
                </div>
              </div>
              {!isAuthenticated && (
                <div className="mt-4 text-center">
                  <span className="text-xs text-dark-200">Sign in to chat</span>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}

      {/* CTA for non-authenticated users */}
      {!isAuthenticated && (
        <div className="card-neon p-8 md:p-12 text-center rounded-3xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">
            Want to connect with these people?
          </h2>
          <p className="text-dark-100 mb-8 max-w-xl mx-auto">
            Create a free account to start chatting with users worldwide. Text or video - your choice.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/signup" className="btn-primary text-lg px-8 py-3">
              Join Random Vibz
            </Link>
            <Link to="/login" className="btn-neon text-lg px-8 py-3">
              Sign In
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function getCountryFlag(countryCode: string): string {
  if (countryCode.length !== 2) return '🏳️';
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}