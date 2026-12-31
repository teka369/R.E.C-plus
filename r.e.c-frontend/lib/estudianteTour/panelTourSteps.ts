import type { TourStepDef } from "./types";

/** Tour completo del panel principal (/estudiante) */
export const PANEL_TOUR_STEPS: TourStepDef[] = [
  {
    popover: {
      title: "Bienvenido a tu espacio de estudiante",
      description:
        "Esta guía recorre tu panel, cada bloque del tablero y todas las secciones del menú lateral. Avanza con «Siguiente», vuelve con «Anterior» o cierra cuando quieras. Si el navegador lo permite, también escucharás cada paso en voz baja.",
      align: "center",
    },
    voice:
      "Bienvenido. Esta guía muestra tu panel de estudiante: resumen, métricas, progreso por materia y cada opción del menú. Usa Siguiente y Anterior, o cierra cuando quieras.",
  },
  {
    selector: "#estudiante-sidebar-nav",
    popover: {
      title: "Tu menú principal",
      description:
        "Desde aquí entras a materiales, temarios, ligas, horario, feedback, gestión académica y recuperaciones. «Panel» te devuelve siempre a esta vista resumen.",
      side: "right",
      align: "start",
    },
    voice:
      "Este es tu menú principal: materiales, temarios, ligas, horario, feedback, gestión académica y recuperaciones. Panel te trae de vuelta al resumen.",
  },
  {
    selector: "#tour-est-hero",
    popover: {
      title: "Cabecera del panel",
      description:
        "Saludo con tu nombre, contexto del panel y tu promedio general cuando el colegio ya cargó notas en gestión académica.",
      side: "bottom",
      align: "start",
    },
    voice:
      "En la cabecera ves tu nombre, un mensaje de contexto y tu promedio general si ya hay datos académicos.",
  },
  {
    selector: "#tour-est-metricas",
    popover: {
      title: "Tu resumen académico",
      description:
        "Ves el promedio y las inasistencias cuando hay registro, materias actuales y recuperaciones pendientes vigentes. Si una consulta falla, no se muestra como cero.",
      side: "bottom",
      align: "center",
    },
    voice:
      "Este resumen muestra tu promedio, materias, recuperaciones pendientes vigentes e inasistencias. Si algo no carga, puedes reintentar.",
  },
  {
    selector: "#tour-est-actividad-semanal",
    popover: {
      title: "Hoy en el horario",
      description:
        "Muestra hasta cuatro bloques de clase de hoy, en hora de Colombia. Abre Ver horario para consultar toda la semana.",
      side: "top",
      align: "start",
    },
    voice:
      "Aquí ves los primeros bloques de clase de hoy. Ver horario abre toda la semana.",
  },
  {
    selector: "#tour-est-progreso-materias",
    popover: {
      title: "Materiales y temarios por materia",
      description:
        "En cada materia ves materiales disponibles de grupo o grado, temarios de tu grupo y la definitiva guardada o el promedio disponible. Los enlaces abren los listados filtrados por esa materia.",
      side: "top",
      align: "start",
    },
    voice:
      "Aquí consultas recursos, temarios de tu grupo, nota si existe y enlaces por materia.",
  },
  {
    selector: "#tour-est-radar",
    popover: {
      title: "Recuperaciones e historial",
      description:
        "Consulta tus pendientes vigentes y el historial completo de pendientes, aprobadas, completadas o rechazadas. Si una matrícula o asignación cambió, el caso anterior sigue disponible en el historial.",
      side: "left",
      align: "start",
    },
    voice:
      "Aquí ves tus recuperaciones vigentes y tu historial personal, incluso si la ventana formal cerró. Usa Ver seguimiento para abrirlas.",
  },
  {
    selector: "#tour-est-agenda",
    popover: {
      title: "Próximos eventos",
      description:
        "Consulta hasta cinco eventos próximos de tu grupo en los siguientes 30 días. El horario completo está en el menú lateral.",
      side: "top",
      align: "start",
    },
    voice:
      "La agenda muestra tus próximos eventos. Ver horario te lleva al calendario completo del grupo.",
  },
  {
    selector: "#tour-est-acciones",
    popover: {
      title: "Acciones recomendadas",
      description:
        "Abre tus notas o todos los materiales desde estos dos atajos. Los enlaces de cada materia y de recuperaciones están en sus propios bloques.",
      side: "left",
      align: "start",
    },
    voice:
      "Desde estos accesos puedes consultar tus notas y todos los materiales.",
  },
  {
    selector: "#nav-estudiante-panel",
    popover: {
      title: "Volver al panel",
      description:
        "Cuando navegues por otras pantallas, «Panel» te devuelve aquí al resumen.",
      side: "right",
      align: "start",
    },
    voice:
      "El ítem Panel del menú te trae siempre de vuelta a esta pantalla.",
  },
  {
    selector: "#nav-estudiante-materiales",
    popover: {
      title: "Materiales",
      description:
        "Recursos que tus docentes publican para tu grupo o grado: archivos, enlaces y videos. Filtra por materia, tipo y vista lista o cuadrícula.",
      side: "right",
      align: "start",
    },
    voice:
      "En Materiales consultas lo que publicaron tus profesores para estudiar, con filtros y vista lista o cuadrícula.",
  },
  {
    selector: "#nav-estudiante-temarios",
    popover: {
      title: "Temarios",
      description:
        "Planes por materia: objetivos, contenidos y fechas. Filtra y abre el detalle de cada temario para leerlo completo.",
      side: "right",
      align: "start",
    },
    voice:
      "Temarios reúne los planes de cada materia; puedes filtrarlos y abrir el detalle para leer el contenido completo.",
  },
  {
    selector: "#nav-estudiante-ligas",
    popover: {
      title: "Ligas",
      description:
        "Vista de rendimiento y ranking de tu grupo respecto a otros, con métricas calculadas a partir de gestión académica y módulos relacionados.",
      side: "right",
      align: "start",
    },
    voice:
      "Ligas muestra el desempeño comparativo de tu grupo y métricas agregadas.",
  },
  {
    selector: "#nav-estudiante-horario",
    popover: {
      title: "Horario",
      description:
        "Tu semana de clases en grilla o lista, con eventos y notas del grupo. Úsalo para ubicarte en tiempo y lugar.",
      side: "right",
      align: "start",
    },
    voice:
      "Horario es tu calendario de clases y eventos del grupo, en grilla o lista.",
  },
  {
    selector: "#nav-estudiante-feedback",
    popover: {
      title: "Feedback",
      description:
        "Observaciones y retroalimentación que dejan tus docentes: fortalezas, mejoras y seguimiento.",
      side: "right",
      align: "start",
    },
    voice:
      "Feedback concentra los comentarios y observaciones de tus profesores sobre tu desempeño.",
  },
  {
    selector: "#nav-estudiante-gestion",
    popover: {
      title: "Gestión académica",
      description:
        "Tus notas por corte o vista global, simulador según la escala del colegio, inasistencias y detalle por materia. Es de consulta para ti como estudiante.",
      side: "right",
      align: "start",
    },
    voice:
      "Gestión académica es donde ves tus notas, cortes, inasistencias y simulaciones según las reglas del colegio.",
  },
  {
    selector: "#nav-estudiante-recuperaciones",
    popover: {
      title: "Recuperaciones",
      description:
        "Solicita recuperaciones o refuerzos cuando el periodo esté activo, revisa actividades, mensajes con el docente y el estado de cada solicitud.",
      side: "right",
      align: "start",
    },
    voice:
      "En Recuperaciones pides apoyo cuando aplica, sigues actividades y chateas con tu docente según el estado de la solicitud.",
  },
  {
    selector: "#estudiante-sidebar-cuenta",
    popover: {
      title: "Cuenta y apariencia",
      description:
        "Tema claro u oscuro, acceso a tu perfil y cierre de sesión. En el menú no aparece «Cambiar contraseña»; esa pantalla está en la ruta dedicada del área estudiante (también enlazada desde tu perfil si el colegio la muestra).",
      side: "right",
      align: "end",
    },
    voice:
      "Abajo cambias el tema, abres tu perfil o cierras sesión. Para cambiar contraseña usa la página Cambiar contraseña del área estudiante.",
  },
  {
    selector: "#tour-est-guia-preferencias",
    popover: {
      title: "Barra «Guía estudiante»",
      description:
        "Desde esta tarjeta puedes mostrar u ocultar la barra de guía. Si está visible, pulsa Repetir para recorrer la pantalla o abre las secciones para ajustar la voz y ver tu progreso.",
      side: "top",
      align: "start",
    },
    voice:
      "Puedes mostrar u ocultar la barra de guía en las demás pantallas. Si la ocultas, vuelve aquí para activarla de nuevo.",
  },
  {
    popover: {
      title: "¡Listo para estudiar con Recedu!",
      description:
        "Ya conoces el panel y el menú. La guía compacta muestra tu progreso; usa Repetir para explorar la pantalla actual y despliega las secciones para continuar. Si prefieres ocultarla, vuelve a la tarjeta al final del panel.",
      align: "center",
    },
    voice:
      "Has terminado la guía del panel. Activa la barra de guía si quieres seguir el progreso y repetir tutoriales en cada sección.",
  },
];
