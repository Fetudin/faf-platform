import { Helmet } from 'react-helmet-async';

const SITE = 'FAF Sanitary Manufacturing PLC';
export default function Seo({ title, description, image, jsonLd }) {
  const full = title ? `${title} | ${SITE}` : SITE;
  return (
    <Helmet>
      <title>{full}</title>
      {description && <meta name="description" content={description} />}
      <meta property="og:title" content={full} />
      <meta property="og:type" content="website" />
      {description && <meta property="og:description" content={description} />}
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content="summary_large_image" />
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </Helmet>
  );
}