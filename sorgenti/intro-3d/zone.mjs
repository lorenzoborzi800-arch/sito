/* ==========================================================================
   360 gradi – intro 3D: zone geografiche e punti usati da tutti gli script
   Coordinate in gradi (WGS84). Le stesse zone sono scritte in scena.js.
   ========================================================================== */
export const ZONE = {
  // Ritagli NASA più dettagliati sopra la Terra intera
  italia:  { lonMin: 6,     lonMax: 20,    latMin: 35,    latMax: 48 },
  sicilia: { lonMin: 12,    lonMax: 16.4,  latMin: 36.4,  latMax: 38.6 },
  // Etna e Catania con il rilievo Copernicus
  etna:    { lonMin: 14.55, lonMax: 15.25, latMin: 37.35, latMax: 37.95 },
  // Mappa OpenStreetMap in tre livelli di dettaglio:
  // esterna (strade principali, Catania e l'aeroporto), media (tutte le strade), vicina (anche gli edifici)
  esterna: { lonMin: 14.86,  lonMax: 15.16,  latMin: 37.40,   latMax: 37.62 },
  media:   { lonMin: 14.955, lonMax: 15.042, latMin: 37.488,  latMax: 37.550 },
  vicina:  { lonMin: 14.980, lonMax: 15.017, latMin: 37.5064, latMax: 37.5352 },
};

/* Agenzia 360 gradi, Via Nunzio Caudullo 3, Misterbianco.
   OpenStreetMap non ha il civico: il punto è all'inizio della via (lato Via Garibaldi),
   dal lato dei numeri dispari. Da controllare (vedi DA-COMPILARE.md). */
export const AGENZIA = { lat: 37.52078, lon: 14.99856 };
