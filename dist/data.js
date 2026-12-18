const days=[
['Viernes','Diagnóstico y fundamentos',120],['Sábado','De la traza al código',240],['Domingo','Simulacro y corrección',240],['Lunes','Repaso final',180],['Martes','Día del examen',10]]
const topics=['Pilas, colas y listas','Colas con prioridad','RAM y complejidad','Recorridos y teoría de grafos','Árboles, BST y AVL','Java de grafos','Java de árboles']
const tasks=[
[0, "19:00", 5, 0, "Traza de cola y pila", "Sin apuntes. Identifica qué se guarda en cada estructura. Completa las cinco vueltas del segundo bucle y escribe la salida exacta. Tienes papel y una tabla opcional.", "Ordinaria · enero 2024 · C4 · B"],
[0, "19:05", 10, 2, "Calcula el coste de la búsqueda", "Cuenta las operaciones RAM. Justifica cuándo termina el bucle y compara el mejor caso, el peor y el caso medio. Declara qué supones para calcular la media.", "Ordinaria · enero 2025 · C1"],
[0, "19:15", 10, 3, "Recorre el grafo desde A", "Escribe los recorridos que pide C3. Respeta el orden alfabético al elegir entre varios vecinos.", "Ordinaria · enero 2024 · C3 · B"],
[0, "19:30", 25, 6, "Compara dos árboles en Java", "Dibuja dos llamadas, escribe el caso base y programa el recuento de coincidencias de posición y valor.", "Ordinaria · enero 2021 · P2"],
[0, "20:30", 25, 0, "Sigue los cambios en una lista", "Rehaz el primer paso que te costó en la traza de hoy. Después resuelve C3 y anota qué posiciones cambian tras cada intercambio.", "Ordinaria · enero 2019 · C3"],
[0, "21:00", 25, 1, "Practica con PriorityQueue", "Lee compareTo y traza las inserciones. Indica qué devuelve peek() y si modifica la cola.", "Extraordinaria · junio 2019 · C4"],
[1, "10:00", 25, 0, "Listas y pila postfija", "Repite el error de ayer y resuelve C1 y C2 en papel. Justifica qué cambia al insertar en una posición.", "Ordinaria · enero 2026 · C1, C2"],
[1, "10:30", 25, 1, "Prioridad, filtro y lista", "Completa los cinco huecos y los dos comentarios. Respeta el límite de dos líneas por hueco.", "Extraordinaria · junio 2026 · C3"],
[1, "11:00", 25, 2, "Cola circular y coste", "Escribe la línea de rotación y la suma del coste según el tamaño de la cola.", "Ordinaria · enero 2026 · C3"],
[1, "11:30", 25, 2, "Complejidad y elección del TAD", "Completa las dos expresiones de C1 y justifica tus elecciones en C2. Corrige el primer fallo antes de parar.", "Extraordinaria · junio 2026 · C1, C2"],
[1, "16:30", 25, 5, "Grafos · traza entre Q y M", "Lee las dos páginas. Dibuja los caminos candidatos de Q a M y calcula el valor de cada uno según la regla del problema. Respeta las direcciones.", "Ordinaria · enero 2026 · P1 · 1/2, P1 · 2/2"],
[1, "17:00", 25, 5, "Grafos · programa el método", "Escribe el método solicitado en P1 y los auxiliares necesarios. Comprueba el resultado con el ejemplo de Q a M.", "Ordinaria · enero 2026 · P1 · 1/2, P1 · 2/2"],
[1, "17:30", 25, 6, "Árboles · dibuja el zigzag", "Resuelve en papel el ejemplo de P3.1. Marca el inicio y las direcciones del recorrido. Define qué información devuelve cada llamada.", "Ordinaria · enero 2026 · P3.1"],
[1, "18:00", 25, 6, "Árboles · programa el zigzag", "Implementa P3.1 en Java. Comprueba el caso de una hoja y un zigzag que no empiece en la raíz.", "Ordinaria · enero 2026 · P3.1"],
[2, "09:00", 120, 7, "Simulacro completo", "Reserva dos horas seguidas. Trabaja en las seis hojas sin ayuda. Marca la tarea hecha para entregar y pasa a las dos sesiones de corrección.", "Extraordinaria · junio 2025 · C1, C2, C3, P2.1–P2.3, P3.1, P3.2"],
[2, "11:30", 25, 7, "Corrige las cuestiones", "Compara tus respuestas con el baremo impreso. Anota puntos y primer error de cada cuestión.", "Extraordinaria · junio 2025 · C1, C2, C3"],
[2, "12:00", 25, 7, "Corrige los dos métodos", "Valora por separado grafos y árboles. Marca las estimaciones y registra tu nota total en las notas. Objetivo de práctica de 5,5 sobre 10.", "Extraordinaria · junio 2025 · P2.1–P2.3, P3.1, P3.2"],
[2, "17:00", 25, 7, "Rehaz el problema de grafos", "Repite P2 sin mirar tu solución. Comprueba qué ocurre al quitar cada vértice y revisa el método en Java.", "Extraordinaria · junio 2025 · P2.1–P2.3"],
[2, "17:30", 25, 7, "Rehaz la clasificación del árbol", "Vuelve a programar P3.2 con el tipo enumerado del enunciado y comprueba los tres resultados posibles.", "Extraordinaria · junio 2025 · P3.2"],
[3, "10:00", 25, 3, "BFS, DFS y articulaciones", "Separa camino y orden de visita. Respeta el desempate de cada convocatoria y justifica los puntos de articulación.", "Ordinaria · enero 2026 · Extraordinaria · junio 2026 · C4, C4"],
[3, "10:30", 25, 4, "BST, AVL y recorridos", "Dibuja cada borrado con su rotación. Explica si la secuencia de inserción de un BST perfecto es única.", "Ordinaria · enero 2026 · Extraordinaria · junio 2026 · C5, C4, C5"],
[3, "11:30", 25, 5, "Reescribe Java de grafos", "Recupera sin mirar el fragmento más débil. Prueba los casos de actor ausente y de distancia límite.", "Extraordinaria · junio 2026 · P3 · 1/2, P3 · 2/2"],
[3, "12:00", 25, 6, "Reescribe Java de árboles", "Justifica la pregunta corta y plantea la recursión para nodos promedio. Prueba una hoja y el árbol vacío.", "Extraordinaria · junio 2026 · P3.1, P3.2"],
[3, "17:00", 25, 7, "Invierte la pila y traza la lista", "Implementa las dos versiones de C1. Después resuelve la traza de C4 y comprueba los estados de la lista y la cola.", "Ordinaria · enero 2023 · C1 · B, C4 · B"],
[3, "17:30", 25, 7, "Prepara el examen y descansa", "Confirma el aula y qué material se permite, prepara la mochila y fija la alarma. Termina a las 18:00.", "Cierre del lunes"],
[4, "Antes de salir", 10, 7, "Repaso opcional", "Lee únicamente tus notas. Prioriza el desayuno, el desplazamiento y llegar con tiempo al examen de las 09:00.", "Martes 22 de diciembre · Madrid"]]
const colors=['layers','star','chart','graph','tree','code','code','book']
