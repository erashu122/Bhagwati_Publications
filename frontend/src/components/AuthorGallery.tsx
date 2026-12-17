import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { GalleryEntry } from '../../../shared/author-gallery';
import { errorMessage, storeRequest } from '../account';

type GalleryCard = Pick<GalleryEntry, 'id' | 'title' | 'caption' | 'kind' | 'eventDate' | 'revealedBy'> & {
  image?: string;
  imageAlt?: string;
  lang?: 'hi';
};

const featuredEvents: GalleryCard[] = [
  {
    id: 'world-youth-skills-day-ai-book-launch',
    kind: 'launch',
    title: 'Artificial Intelligence book launch',
    caption: 'Artificial Intelligence: Opportunities, Challenges and the Future of Humanity was launched on World Youth Skills Day at the India International Centre, New Delhi.',
    eventDate: '2026-07-15',
    revealedBy: 'Dr. Raj Bhushan Choudhary',
    image: '/author-events/world-youth-skills-day-ai-book-launch.jpg',
    imageAlt: 'World Youth Skills Day poster showing guests holding copies of the Artificial Intelligence book on stage',
  },
  {
    id: 'saraswat-samaj-book-launch',
    kind: 'launch',
    title: 'सारस्वत ब्राह्मणः — सरस्वती से सभ्यता तक',
    caption: 'इंद्रप्रस्थ सारस्वत ब्राह्मण समिति के 23 अगस्त के कार्यक्रम में पुस्तक के विमोचन की समूह तस्वीर।',
    eventDate: null,
    revealedBy: '',
    image: '/author-events/saraswat-samaj-book-launch.jpg',
    imageAlt: 'मंच पर पुस्तक की प्रतियाँ लिए अतिथि और समिति के सदस्य',
    lang: 'hi',
  },
  {
    id: 'books-presented-to-sunil-sinha',
    kind: 'achievement',
    title: 'Books presented to Shri Sunil Sinha',
    caption: 'Dr. S. B. Saraswat presented his books to Shri Sunil Sinha of SPMCIL in the presence of Dr. H. Shriniwas.',
    eventDate: null,
    revealedBy: '',
    image: '/author-events/books-presented-to-sunil-sinha.jpg',
    imageAlt: 'Poster showing Dr. S. B. Saraswat presenting a book to Shri Sunil Sinha with Dr. H. Shriniwas present',
  },
  {
    id: 'saraswat-samaj-book-launch-poster',
    kind: 'gallery',
    title: 'सारस्वत समाज कार्यक्रम का स्मृति पोस्टर',
    caption: 'पुस्तक का आवरण, विमोचन की तस्वीर और आयोजन पर लेखक का आभार संदेश।',
    eventDate: null,
    revealedBy: '',
    image: '/author-events/saraswat-samaj-book-launch-poster.jpg',
    imageAlt: 'सारस्वत समाज का स्मृति पोस्टर, जिस पर पुस्तक का आवरण, विमोचन की तस्वीर और आभार संदेश है',
    lang: 'hi',
  },
];

const labels = { gallery: 'Photo gallery', launch: 'Book launch', achievement: 'Achievement' };

export function AuthorGallery({ compact = false }: { compact?: boolean }) {
  const [entries, setEntries] = useState<GalleryCard[]>([]);
  const [error, setError] = useState('');
  const { hash } = useLocation();

  useEffect(() => {
    let active = true;
    storeRequest<{ entries: GalleryEntry[] }>('/author-gallery')
      .then(({ entries }) => {
        if (active) setEntries(entries.map(entry => ({
          ...entry,
          image: entry.hasImage ? '/api/author-gallery/' + entry.id + '/image?v=' + entry.revision : undefined,
        })));
      })
      .catch(error => { if (active) setError(errorMessage(error)); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (compact || hash !== '#author-gallery') return;
    const frame = requestAnimationFrame(() => document.getElementById('author-gallery')?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [compact, hash]);

  const gallery = [...featuredEvents, ...entries];
  return <section className="container section author-gallery" aria-labelledby={compact ? 'home-gallery-title' : 'author-gallery-title'}>
    <div className="section-heading"><div><p className="eyebrow">BEYOND THE BOOKS</p>
      <h2 id={compact ? 'home-gallery-title' : 'author-gallery-title'}>Achievements, launches &amp; memories</h2></div>
      {compact && <Link className="text-link" to="/author#author-gallery">Explore the gallery →</Link>}
    </div>
    <div className="gallery-grid" id={compact ? undefined : 'author-gallery'}>
      {(compact ? gallery.slice(0, 3) : gallery).map(entry => <article className="gallery-card" key={entry.id}>
        {entry.image ? <a href={entry.image} target="_blank" rel="noopener">
          <img loading="lazy" decoding="async" src={entry.image} lang={entry.lang} alt={entry.imageAlt ?? entry.title} width={600} height={400} />
        </a> : <div className="gallery-placeholder">{labels[entry.kind]}</div>}
        <div><p className="eyebrow">{labels[entry.kind]} {entry.eventDate && <time dateTime={entry.eventDate}>· {new Date(entry.eventDate + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</time>}</p>
          <h3 lang={entry.lang}>{entry.title}</h3><p className="gallery-caption" lang={entry.lang}>{entry.caption}</p>
          {entry.revealedBy && <p><strong>Released / presented by</strong> {entry.revealedBy}</p>}
        </div>
      </article>)}
    </div>
    {error && !compact && <p role="alert">More gallery entries couldn’t load. {error}</p>}
  </section>;
}
