CINOVA upgrade package

INSTALLATION
1. In your GitHub repository, open index.html, choose Edit, replace all its contents with this package's index.html, then Commit changes.
2. Repeat for app.js.
3. Do NOT replace styles.css. Open your existing styles.css, paste the included styles.css patch at the very bottom, then Commit changes.
4. Wait for GitHub Pages to rebuild, then refresh the site.

DATABASE COMPATIBILITY
This package uses your existing public.movies and public.watchlist tables, plus the TV tables you already created:
- tv_shows: id, title, description, year, genre, poster_url, backdrop_url, rating, published, created_at
- tv_seasons: id, show_id, season_number, title
- tv_episodes: id, season_id, episode_number, title, description, runtime_minutes, video_url, published

The app queries published TV shows and published episodes. Your existing RLS policies are expected to allow public SELECT only for published catalogue content.

WATCHLIST
The app now supplies both user_id and movie_id when saving a real movie, matching your watchlist table's composite key. Demo placeholder titles are only saved in the current browser session and are not written to Supabase.

STREAMING
A title will only play when its video_url points to a video you own or are authorized to stream. TMDB is a metadata source, not a source of movie files or streaming rights. Do not put a Supabase service-role key in frontend code.

NOTE
The watch_progress table is not wired into this first upgrade yet. This build includes catalogue browsing, movie details/playback, TV seasons/episodes, authentication, and the movie watchlist.
