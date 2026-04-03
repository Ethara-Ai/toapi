import logging
import traceback
from collections import defaultdict
from time import time

import cchardet
import requests
from colorama import Fore
from flask import Flask, jsonify, request
from htmlfetcher import HTMLFetcher
from parse import parse

from toapi.log import logger


class Api:
    def __init__(self, site: str = "", browser: str = None) -> None:
        self.app: Flask = Flask(__name__)
        self.browser = browser and HTMLFetcher(browser=browser)
        self._site = site.strip("/")
        self._routes: list = []
        self._cache = defaultdict(dict)
        self._storage = defaultdict(str)
        self.__init_server()

    def __init_server(self) -> None:
        pass

    def run(self, host="127.0.0.1", port=5000, **options):
        pass

    def absolute_url(self, base_url, url: str) -> str:
        pass

    def convert_string(self, source_string, source_format, target_format):
        pass

    def parse_url(self, full_path: str) -> dict:
        pass

    def fetch(self, url: str) -> str:
        pass

    def route(self, source_format: str, target_format: str) -> callable:
        pass

    def list(self, selector: str) -> callable:
        pass

    def site(self, site: str) -> callable:
        pass
