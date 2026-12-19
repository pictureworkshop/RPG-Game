#!/usr/bin/env python3
"""Lokalny serwer gry Kroniki Popiołu (bez cache).

Uruchom:  python3 serve.py          -> tylko serwer
          python3 serve.py --open   -> serwer + otwarcie gry w przeglądarce
Gra działa pod adresem http://127.0.0.1:8642
"""
import functools
import http.server
import os
import socket
import sys
import threading
import webbrowser

sys.stdout.reconfigure(line_buffering=True)

HOST, PORT = '127.0.0.1', 8642
URL = f'http://{HOST}:{PORT}/'


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass  # bez zaśmiecania okna wpisami o każdym pliku


def port_busy():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((HOST, PORT)) == 0


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    want_open = '--open' in sys.argv
    if port_busy():
        # serwer już działa (np. z poprzedniego uruchomienia) - wystarczy otworzyć grę
        print(f'Serwer gry już działa: {URL}')
        if want_open:
            webbrowser.open(URL)
        return
    handler = functools.partial(NoCache, directory=root)
    server = http.server.ThreadingHTTPServer((HOST, PORT), handler)
    print('=' * 52)
    print('  Kroniki Popiołu')
    print(f'  Gra działa pod adresem: {URL}')
    print('  Zamknij to okno (lub Ctrl+C), aby wyłączyć serwer.')
    print('=' * 52)
    if want_open:
        threading.Timer(0.6, lambda: webbrowser.open(URL)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nSerwer zatrzymany.')


if __name__ == '__main__':
    main()
