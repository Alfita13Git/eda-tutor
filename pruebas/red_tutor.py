"""Pruebas del transporte del tutor sin credenciales ni consultas reales."""
from pathlib import Path
import ssl
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import tutor_web as tutor


class TutorNetwork(unittest.TestCase):
    def setUp(self):
        tutor.alternate_until=0
        self.main=(tutor.HOST,443)
        self.edge=(tutor.EDGE,443)

    @patch.object(tutor.socket,'create_connection')
    def test_prefer_main(self,connect):
        sock=tutor.tutor_socket(self.main,12,None)
        connect.assert_called_once_with(self.main,3,None)
        sock.settimeout.assert_called_once_with(12)
        self.assertEqual(tutor.alternate_until,0)

    @patch.object(tutor.socket,'create_connection')
    def test_timeout_and_return(self,connect):
        connect.side_effect=[TimeoutError(),Mock(),Mock(),Mock()]
        with patch.object(tutor.time,'monotonic',side_effect=[1,7,30,308]):
            for _ in range(3):tutor.tutor_socket(self.main,12,None)
        self.assertEqual([x.args[0] for x in connect.call_args_list],
                         [self.main,self.edge,self.edge,self.main])
        self.assertEqual(tutor.alternate_until,0)

    @patch.object(tutor.socket,'create_connection')
    def test_fallback_down(self,connect):
        tutor.alternate_until=tutor.time.monotonic()+300
        connect.side_effect=[ConnectionRefusedError(),Mock()]
        tutor.tutor_socket(self.main,12,None)
        self.assertEqual([x.args[0] for x in connect.call_args_list],[self.edge,self.main])
        self.assertEqual(tutor.alternate_until,0)

    @patch.object(tutor.socket,'create_connection')
    def test_tls_rejects_before_post(self,connect):
        connect.side_effect=[TimeoutError(),Mock()]
        connection=tutor.TutorConnection(tutor.HOST,timeout=12)
        self.assertTrue(connection._context.check_hostname)
        self.assertEqual(connection._context.verify_mode,ssl.CERT_REQUIRED)
        with patch.object(connection._context,'wrap_socket',side_effect=ssl.SSLCertVerificationError()) as tls:
            with self.assertRaises(ssl.SSLCertVerificationError):
                connection.request('POST','/api/pc-relay',b'{}')
            self.assertEqual(tls.call_args.kwargs['server_hostname'],tutor.HOST)
            tls.call_args.args[0].sendall.assert_not_called()
        self.assertEqual(connect.call_count,2)

    @patch.object(tutor.socket,'create_connection',side_effect=TimeoutError())
    def test_other_hosts_unchanged(self,connect):
        with self.assertRaises(TimeoutError):
            tutor.tutor_socket(('example.invalid',443),12,None)
        connect.assert_called_once_with(('example.invalid',443),12,None)


if __name__=='__main__':
    unittest.main()
