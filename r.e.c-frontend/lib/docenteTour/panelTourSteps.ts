import type { TourStepDef } from "./types";

/** Tour completo del panel principal (/docente) */
export const PANEL_TOUR_STEPS: TourStepDef[] = [
  {
    popover: {
      title: "Bienvenido a Recedu",
      description:
        "Esta guía te muestra tu espacio como docente: el panel de control, cada bloque del tablero y todas las secciones del menú. Puedes avanzar con «Siguiente», volver con «Anterior» o cerrar cuando quieras. También te hablamos en voz baja si el navegador lo permite.",
      align: "center",
    },
    voice:
      "Bienvenido a Recedu. Esta guía recorre tu panel de docente: el resumen, las métricas, los atajos y cada opción del menú lateral. Usa los botones Siguiente y Anterior, o cierra cuando quieras. Si tu navegador tiene voz en español, también escucharás cada paso.",
  },
  {
    selector: "#docente-sidebar-nav",
    popover: {
      title: "Tu menú principal",
      description:
        "Desde aquí entras a todo: materiales, horarios, temarios, feedback, gestión académica, recuperaciones y ligas. El ítem «Panel» siempre te trae de vuelta a esta vista resumen.",
      side: "right",
      align: "start",
    },
    voice:
      "Este es tu menú principal. Desde aquí llegas a materiales, horarios, temarios, feedback, gestión académica, recuperaciones y ligas. La opción Panel te devuelve siempre a este resumen.",
  },
  {
    selector: "#tour-docente-hero",
    popover: {
      title: "Cabecera del panel",
      description:
        "Aquí ves tu nombre y un mensaje de contexto. Es el punto de partida para revisar de un vistazo cómo van tus grupos, publicaciones y recuperaciones.",
      side: "bottom",
      align: "start",
    },
    voice:
      "En la cabecera aparece tu nombre y los totales de asignaciones, publicaciones, horario y recuperaciones vigentes.",
  },
  {
    selector: "#resumen-periodo",
    popover: {
      title: "Resumen de tus asignaciones y recursos",
      description:
        "Consulta tus asignaciones, el total de materiales y temarios en ellas y los bloques de horario. Si una consulta falla, te lo indicamos para que reintentes.",
      side: "bottom",
      align: "center",
    },
    voice:
      "Aquí están tus asignaciones, publicaciones y bloques de horario. Si no se pueden consultar, usa Reintentar.",
  },
  {
    selector: "#tour-docente-pulso",
    popover: {
      title: "Pulso de hoy",
      description:
        "Solicitudes pendientes que conservan matrícula y asignación vigentes. Los casos anteriores permanecen en el historial; solo puedes operar cuando la ventana formal está abierta.",
      side: "left",
      align: "start",
    },
    voice:
      "Este número cuenta solicitudes pendientes vigentes, no las antiguas sin asignación. Revisa la ventana de recuperación antes de responder.",
  },
  {
    selector: "#btn-nueva-nota",
    popover: {
      title: "Registrar nota o seguimiento",
      description:
        "Te lleva directo a Gestión académica, donde registras notas, avances e inasistencias por estudiante y grupo.",
      side: "left",
      align: "center",
    },
    voice:
      "Con «Nueva nota» entras rápido a Gestión académica, donde registras notas, avances e inasistencias por estudiante.",
  },
  {
    selector: "#tour-actividad-semanal",
    popover: {
      title: "Hoy en mis materias",
      description:
        "Revisa hasta cuatro bloques de hoy de tus materias asignadas y los bloques generales de tus grupos, en hora de Colombia. Abre Ver horario para el calendario completo.",
      side: "top",
      align: "start",
    },
    voice:
      "Aquí están los primeros bloques de hoy en tus materias y los generales de tus grupos. Ver horario abre el calendario completo.",
  },
  {
    selector: "#tabla-grupos",
    popover: {
      title: "Asignaciones por grupo y materia",
      description:
        "Cada fila corresponde a una materia y un grupo vigente. Usa Notas o Materiales para ir al módulo correspondiente.",
      side: "top",
      align: "start",
    },
    voice:
      "En cada asignación ves materia, grado y grupo. Los enlaces te llevan a Notas o Materiales.",
  },
  {
    selector: "#tour-docente-indicadores",
    popover: {
      title: "Recuperaciones: pendientes e historial",
      description:
        "El historial completo distingue pendientes, aprobadas, completadas y rechazadas. Consulta las cuatro solicitudes vigentes que llevan más tiempo esperando y los casos anteriores que necesitan Secretaría.",
      side: "left",
      align: "start",
    },
    voice:
      "Aquí ves el historial completo y las solicitudes vigentes más antiguas. Si cerró la ventana, el historial permanece disponible.",
  },
  {
    selector: "#tour-docente-agenda",
    popover: {
      title: "Próximos eventos",
      description:
        "Consulta hasta cinco próximos eventos de los siguientes 30 días de tus grupos. El horario completo está en el menú lateral.",
      side: "top",
      align: "start",
    },
    voice:
      "La agenda próxima lista tus eventos más cercanos. Con Ver horarios pasas al calendario completo para organizar clases y sesiones.",
  },
  {
    selector: "#tour-docente-acciones",
    popover: {
      title: "Atajos del día a día",
      description:
        "Crea un material o consulta tus temarios desde estos dos atajos. Para notas usa Registrar notas; para recuperaciones usa Gestionar en su sección.",
      side: "left",
      align: "start",
    },
    voice:
      "Los dos atajos de aquí son crear material y abrir temarios. Registras notas desde la cabecera y recuperaciones desde su sección.",
  },
  {
    selector: "#nav-docente-panel",
    popover: {
      title: "Volver al panel",
      description:
        "Cuando navegues por otras pantallas, «Panel» te devuelve aquí al resumen con métricas y atajos.",
      side: "right",
      align: "start",
    },
    voice:
      "El ítem Panel del menú te trae siempre de vuelta a esta pantalla de resumen.",
  },
  {
    selector: "#nav-docente-materiales",
    popover: {
      title: "Materiales",
      description:
        "Publica y organiza recursos por grupo y materia: archivos, enlaces y contenidos que ven tus estudiantes. Desde allí también puedes crear material nuevo.",
      side: "right",
      align: "start",
    },
    voice:
      "En Materiales publicas y organizas recursos por grupo y materia: lo que tus estudiantes consultan. Desde ahí también creas contenido nuevo.",
  },
  {
    selector: "#nav-docente-horarios",
    popover: {
      title: "Horarios",
      description:
        "Consulta y administra la agenda de tus grupos: bloques, eventos y sesiones para planificar el calendario de clase.",
      side: "right",
      align: "start",
    },
    voice:
      "Horarios es tu agenda por grupos: bloques y eventos para planificar las sesiones.",
  },
  {
    selector: "#nav-docente-temarios",
    popover: {
      title: "Temarios",
      description:
        "Planifica contenidos por periodo, activa el temario que deben seguir tus estudiantes y alinea lo que enseñas con lo que publicas.",
      side: "right",
      align: "start",
    },
    voice:
      "Temarios sirve para planificar y activar el contenido por periodo, alineado con lo que enseñas y publicas.",
  },
  {
    selector: "#nav-docente-feedback",
    popover: {
      title: "Feedback",
      description:
        "Espacio de retroalimentación y seguimiento del avance de tus estudiantes según lo que el colegio configure en la plataforma.",
      side: "right",
      align: "start",
    },
    voice:
      "Feedback concentra la retroalimentación y el seguimiento del avance de tus estudiantes.",
  },
  {
    selector: "#nav-docente-gestion",
    popover: {
      title: "Gestión académica",
      description:
        "El corazón del seguimiento por alumno: notas, registros e inasistencias asociados a tus grupos y materias.",
      side: "right",
      align: "start",
    },
    voice:
      "Gestión académica es donde registras notas, avances e inasistencias por cada estudiante.",
  },
  {
    selector: "#nav-docente-recuperaciones",
    popover: {
      title: "Recuperaciones",
      description:
        "Revisa solicitudes de tus estudiantes, responde y marca actividades según las reglas del colegio. Si hay pendientes, a veces verás un aviso en el menú.",
      side: "right",
      align: "start",
    },
    voice:
      "En Recuperaciones atiendes las solicitudes de los estudiantes y das seguimiento a las actividades. El menú puede mostrarte si hay pendientes.",
  },
  {
    selector: "#nav-docente-ligas",
    popover: {
      title: "Ligas",
      description:
        "Accede a métricas y enlaces útiles por grupo para acompañar el desempeño y la comunicación con tus clases.",
      side: "right",
      align: "start",
    },
    voice:
      "Ligas reúne métricas y enlaces útiles por grupo para acompañar a tus clases.",
  },
  {
    selector: "#docente-sidebar-cuenta",
    popover: {
      title: "Cuenta y apariencia",
      description:
        "Cambia entre claro y oscuro, abre tu perfil para revisar datos y cierra sesión cuando termines. El enlace de perfil también lleva a cambiar contraseña cuando lo necesites.",
      side: "right",
      align: "end",
    },
    voice:
      "Abajo tienes el tema claro u oscuro, tu perfil y cerrar sesión. Desde el perfil también puedes actualizar tu contraseña cuando haga falta.",
  },
  {
    selector: "#tour-docente-guia-preferencias",
    popover: {
      title: "Mostrar u ocultar la barra de guía",
      description:
        "Desde esta tarjeta puedes mostrar u ocultar la barra de guía. Si está visible, pulsa Repetir para recorrer la pantalla o abre las secciones para ajustar la voz y ver tu progreso.",
      side: "top",
      align: "start",
    },
    voice:
      "Al final del panel puedes mostrar u ocultar la barra de guía en las demás pantallas. Si la ocultas, reactívala aquí cuando quieras volver a ver los tutoriales.",
  },
  {
    popover: {
      title: "¡Listo para enseñar con Recedu!",
      description:
        "Ya conoces el panel y el menú. La guía compacta muestra tu progreso; usa Repetir para explorar la pantalla actual y despliega las secciones para continuar. Si prefieres ocultarla, vuelve a la tarjeta al final del panel.",
      align: "center",
    },
    voice:
      "Has terminado la guía del panel. Activa la barra de guía si quieres seguir el progreso y repetir tutoriales en cada sección. Mucho éxito con tus grupos en Recedu.",
  },
];
