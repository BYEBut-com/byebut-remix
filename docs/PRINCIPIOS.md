# PRINCIPIOS — ByeBut

> Reglas del operador, explícitas. Fuente: notas de trabajo del dueño,
> registradas 2026-11-14. Aplican a todo el sistema y a todo agente que lo toque.

## Método (las 4 reglas)

1. **Idea clara** — si no se puede decir en una frase, no está lista para ser código.
2. **Supuesto visible** — todo supuesto se declara; nada se asume en silencio.
3. **Prueba reproducible** — toda decisión importante deja un test o un comando que otro puede correr.
4. **Decisión reversible cuando sea posible** — si no se puede deshacer, se documenta por qué se tomó.

Complemento operativo: **exponer los supuestos, medir, probar y dejar trazabilidad**
es la mejor forma de que una decisión pueda ser revisada por otro.

## Frases rectoras

- **"El que necesita gritar lo que hace todavía no lo terminó."**
  La validación externa no es el objetivo; la obra terminada y funcionando lo es.
  El secreto (trade secret + patent pending) es ventaja, no castigo.
- **"Ver la oportunidad antes de que sea obvia y bancarla cuando todos dudan."**
- **Velocidad × veracidad = ventaja. Velocidad sola = confusión organizada.**
  (La velocidad de información gana solo si la información está verificada —
  por eso existen el fact-checker, el quality gate y la regla NO ESPECULACIÓN.)

## Arquitectura como organismo

El sistema se concibe como un cuerpo/sistema nervioso, no como un chatbot:

- **Memoria**: `.agents/training/canonical/` (dataset verificado, crece solo)
- **Instinto**: pesos del modelo fine-tuneado (forma de pensar, destilada)
- **Reflejos**: loop predict → execute → learn entre sidecars
- **Sistema inmune**: quality gate que rechaza datos `[SIMULATED]` o sin confidence
- **Sangre**: Redis Streams `byebut:agent_events` + OpenTelemetry (trazas en cada llamada)
- **Sentidos**: WebResearchClient, fact-checker, research agents (7 APIs públicas)
- **Nada se borra**: el código huérfano es IP dormida; todo lo creado existe por algo

## Postura

- Soberanía local primero: inferencia propia, datos propios, nada sale del perímetro.
- No especulación: toda predicción declara fuentes, metodología y margen de error.
- Genuino: el sistema existe para construir algo que ayude y beneficie.
