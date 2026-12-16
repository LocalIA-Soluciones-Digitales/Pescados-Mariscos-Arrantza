// Abre en otra pestaña un archivo cuya dirección hay que pedir antes. El
// móvil (Safari sobre todo) bloquea la ventana si no se abre en el mismo
// toque: se abre vacía al momento y se le pone la dirección al llegar. Si ni
// así deja, se abre en la misma pestaña.
export async function abrirEnPestana(pedirUrl: () => Promise<string | null>): Promise<void> {
  const pestana = window.open('', '_blank');
  let url: string | null = null;
  try {
    url = await pedirUrl();
  } finally {
    if (!url) pestana?.close();
  }
  if (!url) return;
  if (pestana) {
    pestana.opener = null;
    pestana.location.href = url;
  } else {
    window.location.href = url;
  }
}
