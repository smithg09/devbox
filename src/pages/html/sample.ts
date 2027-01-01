export const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Opening hours</title>
    <style>
      .closed {
        color: #884400;
        font-weight: bold;
      }
    </style>
  </head>
  <body>
    <!-- Updated every season -->
    <h1>Opening hours</h1>
    <ul>
      <li>Monday to Friday: 9:00 to 18:00</li>
      <li class="closed">Sunday: closed</li>
    </ul>
    <script>
      const today = new Date().getDay();
      if (today === 0) {
        document.title = "Closed today";
      }
    </script>
  </body>
</html>
`;
